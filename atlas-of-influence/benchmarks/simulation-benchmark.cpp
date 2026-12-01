#include "atlas/backend/domain/simulation.hpp"

#include <chrono>
#include <exception>
#include <iostream>
#include <string>

int main() {
    try {
        auto world = atlas::backend::make_demo_world();
        const auto prototype = world.countries.front();
        world.countries.clear();
        world.memory.clear();
        world.countries.reserve(1000);
        for (unsigned int index = 0; index < 1000; ++index) {
            auto country = prototype;
            country.code = "fixture-" + std::to_string(index);
            country.name = country.code;
            world.countries.push_back(std::move(country));
        }
        atlas::backend::Simulation simulation{std::move(world)};
        const auto start = std::chrono::steady_clock::now();
        for (int month = 0; month < 120; ++month) {
            const auto decisions = simulation.advance_month();
            static_cast<void>(decisions);
        }
        const auto elapsed = std::chrono::duration<double, std::milli>(
            std::chrono::steady_clock::now() - start).count();
        std::cout << "{\"fixture\":\"synthetic-utility-ai-only\",\"countries\":1000,"
                     "\"months\":120,\"elapsedMs\":" << elapsed << "}\n";
        return 0;
    } catch (const std::exception& error) {
        std::cerr << error.what() << '\n';
        return 1;
    }
}
