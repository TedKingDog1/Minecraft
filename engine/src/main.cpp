#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <vector>
#include <emscripten/bind.h>

namespace infyniti {

static std::vector<float> gHeightmap;
static int gHeightmapWidth = 0;
static int gHeightmapDepth = 0;
static float gHeightmapMaxHeight = 56.0f;

enum class BlockType : uint8_t {
    Air = 0,
    Grass = 1,
    Dirt = 2,
    Stone = 3
};

class VoxelChunk {
public:
    static constexpr int SIZE_X = 16;
    static constexpr int SIZE_Y = 64;
    static constexpr int SIZE_Z = 16;
    static constexpr int TOTAL = SIZE_X * SIZE_Y * SIZE_Z;

private:
    std::array<uint8_t, TOTAL> blocks{};
    int chunkX = 0;
    int chunkZ = 0;
    static constexpr uint32_t TERRAIN_VARIATION = 12345;

    static constexpr std::array<int, 3> DIMS = {
        SIZE_X, SIZE_Y, SIZE_Z
    };

    int index(int x, int y, int z) const {
        return x + SIZE_X * (y + SIZE_Y * z);
    }

    bool valid(int x, int y, int z) const {
        return x >= 0 && x < SIZE_X &&
               y >= 0 && y < SIZE_Y &&
               z >= 0 && z < SIZE_Z;
    }

    uint8_t get(int x, int y, int z) const {
        if (!valid(x, y, z)) return 0;
        return blocks[index(x, y, z)];
    }

    static float randomValue(int x, int z, uint32_t seed) {
        uint32_t h = seed
            ^ (static_cast<uint32_t>(x) * 374761393u)
            ^ (static_cast<uint32_t>(z) * 668265263u);

        h = (h ^ (h >> 13)) * 1274126177u;
        h ^= h >> 16;

        return (static_cast<float>(h) / 4294967295.0f) * 2.0f - 1.0f;
    }

    static float valueNoise(float x, float z, uint32_t seed) {
        int x0 = static_cast<int>(std::floor(x));
        int z0 = static_cast<int>(std::floor(z));

        float tx = x - x0;
        float tz = z - z0;

        tx = tx * tx * (3.0f - 2.0f * tx);
        tz = tz * tz * (3.0f - 2.0f * tz);

        float a = randomValue(x0, z0, seed) * (1 - tx)
                + randomValue(x0 + 1, z0, seed) * tx;

        float b = randomValue(x0, z0 + 1, seed) * (1 - tx)
                + randomValue(x0 + 1, z0 + 1, seed) * tx;

        return a * (1 - tz) + b * tz;
    }

    static float smoothStep(float edge0, float edge1, float value) {
        float t = std::clamp(
            (value - edge0) / (edge1 - edge0), 0.0f, 1.0f
        );
        return t * t * (3.0f - 2.0f * t);
    }

    static float sampleHeightmap(float x, float z) {
        const float maxX = static_cast<float>(gHeightmapWidth - 1);
        const float maxZ = static_cast<float>(gHeightmapDepth - 1);
        x = std::clamp(x, 0.0f, maxX);
        z = std::clamp(z, 0.0f, maxZ);

        const int x0 = static_cast<int>(std::floor(x));
        const int z0 = static_cast<int>(std::floor(z));
        const int x1 = std::min(x0 + 1, gHeightmapWidth - 1);
        const int z1 = std::min(z0 + 1, gHeightmapDepth - 1);
        const float tx = x - static_cast<float>(x0);
        const float tz = z - static_cast<float>(z0);

        const float a = gHeightmap[z0 * gHeightmapWidth + x0] * (1.0f - tx)
                      + gHeightmap[z0 * gHeightmapWidth + x1] * tx;
        const float b = gHeightmap[z1 * gHeightmapWidth + x0] * (1.0f - tx)
                      + gHeightmap[z1 * gHeightmapWidth + x1] * tx;
        return a * (1.0f - tz) + b * tz;
    }

    static float terrainHeightSmooth(float x, float z, uint32_t worldSeed) {
        if (gHeightmapWidth >= 2 && gHeightmapDepth >= 2) {
            return 1.0f + sampleHeightmap(x, z) * gHeightmapMaxHeight;
        }
        // Broad elevation changes and gentle lowland variation.
        float continental = valueNoise(
            x * 0.012f, z * 0.012f, worldSeed
        );

        float hills = valueNoise(
            x * 0.035f, z * 0.035f, worldSeed + 101
        );

        // Large-scale regions determine where mountain ranges form.
        float mountainRegion = valueNoise(
            x * 0.009f, z * 0.009f, worldSeed + 211
        );

        float mountainMask = smoothStep(
            -0.05f, 0.55f, mountainRegion
        );

        // Ridged noise creates sharper peaks and long mountain ridges.
        float ridgeNoise = valueNoise(
            x * 0.045f, z * 0.045f, worldSeed + 307
        );

        float ridge = 1.0f - std::abs(ridgeNoise);
        ridge = std::pow(ridge, 1.65f);

        float lowlandHeight =
            10.0f + continental * 3.0f + hills * 2.0f;

        float mountainHeight =
            8.0f + ridge * 30.0f + hills * 3.0f;

        float finalHeight =
            lowlandHeight + mountainMask * mountainHeight;

        return std::clamp(finalHeight, 3.0f, static_cast<float>(SIZE_Y - 4));
    }


    static int terrainHeight(int x, int z, uint32_t worldSeed) {
        return static_cast<int>(std::round(terrainHeightSmooth(x, z, worldSeed)));
    }

    static uint8_t surfaceType(
        int x, int z, uint32_t worldSeed, int height
    ) {
        // Higher peaks and steep slopes expose rock.
        if (height >= 42) {
            return static_cast<uint8_t>(BlockType::Stone);
        }

        int east = terrainHeight(x + 1, z, worldSeed);
        int west = terrainHeight(x - 1, z, worldSeed);
        int north = terrainHeight(x, z + 1, worldSeed);
        int south = terrainHeight(x, z - 1, worldSeed);

        int slope = std::abs(east - west) + std::abs(north - south);

        if (slope >= 7) {
            return static_cast<uint8_t>(BlockType::Stone);
        }

        return static_cast<uint8_t>(BlockType::Grass);
    }

    uint8_t sampleWorld(int x, int y, int z) const {
        if (y < 0 || y >= SIZE_Y) return 0;

        int height = terrainHeight(x, z, TERRAIN_VARIATION);

        if (y > height) return 0;

        if (y == height) {
            return surfaceType(x, z, TERRAIN_VARIATION, height);
        }

        if (y >= height - 3) {
            return static_cast<uint8_t>(BlockType::Dirt);
        }

        return static_cast<uint8_t>(BlockType::Stone);
    }

    uint8_t sample(int x, int y, int z) const {
        if (y < 0 || y >= SIZE_Y) return 0;

        if (x >= 0 && x < SIZE_X && z >= 0 && z < SIZE_Z) {
            return get(x, y, z);
        }

        return sampleWorld(
            chunkX * SIZE_X + x,
            y,
            chunkZ * SIZE_Z + z
        );
    }

    void addVertex(
        std::vector<float>& mesh,
        const std::array<float, 3>& p,
        const std::array<float, 3>& normal,
        const std::array<float, 3>& color
    ) const {
        for (float value : p) mesh.push_back(value);
        for (float value : normal) mesh.push_back(value);
        for (float value : color) mesh.push_back(value);
    }

public:
    VoxelChunk() = default;

    static int size() {
        return SIZE_X;
    }

    static int height() {
        return SIZE_Y;
    }

    static float terrainHeightAt(float x, float z) {
        return terrainHeightSmooth(x, z, TERRAIN_VARIATION);
    }

    static bool setHeightmap(
        int width, int depth, float maxHeight,
        const std::vector<float>& values
    ) {
        if (width < 2 || depth < 2 ||
            values.size() != static_cast<size_t>(width) * static_cast<size_t>(depth) ||
            !std::isfinite(maxHeight) || maxHeight < 1.0f ||
            maxHeight > static_cast<float>(SIZE_Y - 5)) {
            return false;
        }

        gHeightmap = values;
        for (float& value : gHeightmap) {
            value = std::clamp(value, 0.0f, 1.0f);
        }
        gHeightmapWidth = width;
        gHeightmapDepth = depth;
        gHeightmapMaxHeight = maxHeight;
        return true;
    }

    static bool hasHeightmap() {
        return gHeightmapWidth >= 2 && gHeightmapDepth >= 2;
    }

    static int mapWidth() {
        return hasHeightmap() ? gHeightmapWidth - 1 : 0;
    }

    static int mapDepth() {
        return hasHeightmap() ? gHeightmapDepth - 1 : 0;
    }

    void generateTerrain(int cx, int cz) {
        blocks.fill(0);

        chunkX = cx;
        chunkZ = cz;

        for (int x = 0; x < SIZE_X; x++) {
            for (int z = 0; z < SIZE_Z; z++) {
                int worldX = cx * SIZE_X + x;
                int worldZ = cz * SIZE_Z + z;

                int top = terrainHeight(worldX, worldZ, TERRAIN_VARIATION);
                uint8_t surface = surfaceType(
                    worldX, worldZ, TERRAIN_VARIATION, top
                );

                for (int y = 0; y <= top; y++) {
                    uint8_t type;

                    if (y == top) {
                        type = surface;
                    } else if (y >= top - 3) {
                        type = static_cast<uint8_t>(BlockType::Dirt);
                    } else {
                        type = static_cast<uint8_t>(BlockType::Stone);
                    }

                    blocks[index(x, y, z)] = type;
                }
            }
        }
    }

    int countNonAir() const {
        int count = 0;

        for (uint8_t block : blocks) {
            if (block != 0) count++;
        }

        return count;
    }

    std::vector<float> buildMesh() const {
        std::vector<float> mesh;
        using Vec3 = std::array<float, 3>;
        const int originX = chunkX * SIZE_X;
        const int originZ = chunkZ * SIZE_Z;

        auto density = [&](float x, float y, float z) {
            return terrainHeightSmooth(
                static_cast<float>(originX) + x,
                static_cast<float>(originZ) + z,
                TERRAIN_VARIATION
            ) - y;
        };
        auto normalAt = [&](const Vec3& p) {
            constexpr float e = 0.5f;
            Vec3 n{
                -(density(p[0]+e,p[1],p[2])-density(p[0]-e,p[1],p[2])),
                -(density(p[0],p[1]+e,p[2])-density(p[0],p[1]-e,p[2])),
                -(density(p[0],p[1],p[2]+e)-density(p[0],p[1],p[2]-e))
            };
            float len=std::sqrt(n[0]*n[0]+n[1]*n[1]+n[2]*n[2]);
            if(len<0.00001f)return Vec3{0.0f,1.0f,0.0f};
            return Vec3{n[0]/len,n[1]/len,n[2]/len};
        };
        auto interpolate=[](const Vec3& p,const Vec3& q,float dp,float dq) {
            float t=std::clamp(dp/(dp-dq),0.0f,1.0f);
            return Vec3{p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t,p[2]+(q[2]-p[2])*t};
        };
        auto emitTriangle=[&](Vec3 p,Vec3 q,Vec3 r) {
            Vec3 np=normalAt(p),nq=normalAt(q),nr=normalAt(r);
            Vec3 u{q[0]-p[0],q[1]-p[1],q[2]-p[2]};
            Vec3 v{r[0]-p[0],r[1]-p[1],r[2]-p[2]};
            Vec3 face{u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]};
            if(face[0]*(np[0]+nq[0]+nr[0])+face[1]*(np[1]+nq[1]+nr[1])+face[2]*(np[2]+nq[2]+nr[2])<0.0f){
                std::swap(q,r);std::swap(nq,nr);
            }
            auto color=[](const Vec3& p,const Vec3& n){
                if(p[1]>49.0f)return Vec3{0.82f,0.86f,0.88f};
                if(n[1]<0.76f||p[1]>37.0f)return Vec3{0.43f,0.45f,0.46f};
                return Vec3{0.25f,0.56f,0.18f};
            };
            addVertex(mesh,p,np,color(p,np));
            addVertex(mesh,q,nq,color(q,nq));
            addVertex(mesh,r,nr,color(r,nr));
        };

        // Six tetrahedra per voxel cell form a smooth interpolated isosurface.
        constexpr int tetra[6][4]={{0,5,1,6},{0,1,2,6},{0,2,3,6},{0,3,7,6},{0,7,4,6},{0,4,5,6}};
        constexpr int offset[8][3]={{0,0,0},{1,0,0},{1,1,0},{0,1,0},{0,0,1},{1,0,1},{1,1,1},{0,1,1}};
        for(int x=0;x<SIZE_X;++x)for(int y=0;y<SIZE_Y;++y)for(int z=0;z<SIZE_Z;++z){
            Vec3 p[8];float d[8];
            for(int k=0;k<8;++k){
                p[k]={static_cast<float>(x+offset[k][0]),static_cast<float>(y+offset[k][1]),static_cast<float>(z+offset[k][2])};
                d[k]=density(p[k][0],p[k][1],p[k][2]);
            }
            for(const auto& t:tetra){
                int in[4],out[4],ni=0,no=0;
                for(int k=0;k<4;++k){int id=t[k];if(d[id]>=0.0f)in[ni++]=id;else out[no++]=id;}
                if(ni==0||ni==4)continue;
                auto edge=[&](int i,int j){return interpolate(p[i],p[j],d[i],d[j]);};
                if(ni==1)emitTriangle(edge(in[0],out[0]),edge(in[0],out[1]),edge(in[0],out[2]));
                else if(ni==3)emitTriangle(edge(out[0],in[0]),edge(out[0],in[1]),edge(out[0],in[2]));
                else{
                    Vec3 a0=edge(in[0],out[0]),b0=edge(in[0],out[1]);
                    Vec3 c0=edge(in[1],out[0]),d0=edge(in[1],out[1]);
                    emitTriangle(a0,c0,d0);emitTriangle(a0,d0,b0);
                }
            }
        }
        return mesh;
    }
};

}

EMSCRIPTEN_BINDINGS(infyniti_worlds) {
    emscripten::register_vector<float>("FloatVector");

    emscripten::class_<infyniti::VoxelChunk>("VoxelChunk")
        .constructor<>()
        .class_function("size", &infyniti::VoxelChunk::size)
        .class_function("height", &infyniti::VoxelChunk::height)
        .class_function("setHeightmap", &infyniti::VoxelChunk::setHeightmap)
        .class_function("hasHeightmap", &infyniti::VoxelChunk::hasHeightmap)
        .class_function("mapWidth", &infyniti::VoxelChunk::mapWidth)
        .class_function("mapDepth", &infyniti::VoxelChunk::mapDepth)
        .class_function(
            "terrainHeightAt",
            &infyniti::VoxelChunk::terrainHeightAt
        )
        .function("generateTerrain", &infyniti::VoxelChunk::generateTerrain)
        .function("countNonAir", &infyniti::VoxelChunk::countNonAir)
        .function("buildMesh", &infyniti::VoxelChunk::buildMesh);
}
