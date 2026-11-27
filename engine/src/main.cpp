#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <vector>
#include <emscripten/bind.h>

namespace infyniti {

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
    uint32_t seed = 12345;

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

    static int terrainHeight(int x, int z, uint32_t worldSeed) {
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

        return std::clamp(
            static_cast<int>(std::round(finalHeight)),
            3,
            SIZE_Y - 4
        );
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

        int height = terrainHeight(x, z, seed);

        if (y > height) return 0;

        if (y == height) {
            return surfaceType(x, z, seed, height);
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

    static int terrainHeightAt(int x, int z, uint32_t worldSeed) {
        return terrainHeight(x, z, worldSeed);
    }

    void generateTerrain(int cx, int cz, uint32_t worldSeed) {
        blocks.fill(0);

        chunkX = cx;
        chunkZ = cz;
        seed = worldSeed;

        for (int x = 0; x < SIZE_X; x++) {
            for (int z = 0; z < SIZE_Z; z++) {
                int worldX = cx * SIZE_X + x;
                int worldZ = cz * SIZE_Z + z;

                int top = terrainHeight(worldX, worldZ, seed);
                uint8_t surface = surfaceType(
                    worldX, worldZ, seed, top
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

        for (int d = 0; d < 3; d++) {
            int u = (d + 1) % 3;
            int v = (d + 2) % 3;

            int dimD = DIMS[d];
            int dimU = DIMS[u];
            int dimV = DIMS[v];

            std::vector<int> mask(dimU * dimV);

            std::array<int, 3> x{0, 0, 0};

            for (x[d] = -1; x[d] < dimD; x[d]++) {
                std::fill(mask.begin(), mask.end(), 0);

                for (int j = 0; j < dimV; j++) {
                    for (int i = 0; i < dimU; i++) {
                        x[u] = i;
                        x[v] = j;

                        uint8_t a = sample(x[0], x[1], x[2]);

                        auto neighbor = x;
                        neighbor[d]++;

                        uint8_t b = sample(
                            neighbor[0], neighbor[1], neighbor[2]
                        );

                        int value = 0;

                        if (a != 0 && b == 0) {
                            value = a;
                        } else if (a == 0 && b != 0) {
                            value = -static_cast<int>(b);
                        }

                        mask[i + j * dimU] = value;
                    }
                }

                for (int j = 0; j < dimV; j++) {
                    for (int i = 0; i < dimU;) {
                        int value = mask[i + j * dimU];

                        if (value == 0) {
                            i++;
                            continue;
                        }

                        int width = 1;

                        while (
                            i + width < dimU &&
                            mask[i + width + j * dimU] == value
                        ) {
                            width++;
                        }

                        int faceHeight = 1;
                        bool done = false;

                        while (j + faceHeight < dimV && !done) {
                            for (int k = 0; k < width; k++) {
                                if (
                                    mask[i + k + (j + faceHeight) * dimU]
                                    != value
                                ) {
                                    done = true;
                                    break;
                                }
                            }

                            if (!done) faceHeight++;
                        }

                        std::array<float, 3> p{
                            static_cast<float>(x[0]),
                            static_cast<float>(x[1]),
                            static_cast<float>(x[2])
                        };

                        p[d] += 1.0f;
                        p[u] = static_cast<float>(i);
                        p[v] = static_cast<float>(j);

                        std::array<float, 3> du{0, 0, 0};
                        std::array<float, 3> dv{0, 0, 0};

                        du[u] = static_cast<float>(width);
                        dv[v] = static_cast<float>(faceHeight);

                        auto p1 = p;
                        auto p2 = p;
                        auto p3 = p;

                        for (int k = 0; k < 3; k++) {
                            p1[k] += du[k];
                            p2[k] += du[k] + dv[k];
                            p3[k] += dv[k];
                        }

                        float sign = value > 0 ? 1.0f : -1.0f;

                        std::array<float, 3> normal{0, 0, 0};
                        normal[d] = sign;

                        std::array<float, 3> color;

                        switch (std::abs(value)) {
                            case 1:
                                color = {0.25f, 0.65f, 0.19f};
                                break;
                            case 2:
                                color = {0.42f, 0.25f, 0.13f};
                                break;
                            default:
                                color = {0.48f, 0.49f, 0.51f};
                                break;
                        }

                        std::array<std::array<float, 3>, 4> corners;

                        if (sign > 0) {
                            corners = {p, p1, p2, p3};
                        } else {
                            corners = {p, p3, p2, p1};
                        }

                        int triangles[6] = {0, 1, 2, 0, 2, 3};

                        for (int t : triangles) {
                            addVertex(mesh, corners[t], normal, color);
                        }

                        for (int row = 0; row < faceHeight; row++) {
                            for (int col = 0; col < width; col++) {
                                mask[i + col + (j + row) * dimU] = 0;
                            }
                        }

                        i += width;
                    }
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
        .class_function(
            "terrainHeightAt",
            &infyniti::VoxelChunk::terrainHeightAt
        )
        .function("generateTerrain", &infyniti::VoxelChunk::generateTerrain)
        .function("countNonAir", &infyniti::VoxelChunk::countNonAir)
        .function("buildMesh", &infyniti::VoxelChunk::buildMesh);
}
