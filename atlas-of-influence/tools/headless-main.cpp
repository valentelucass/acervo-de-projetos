#include "atlas/backend/domain/simulation.hpp"
#include "atlas/database/save_repository.hpp"

#include <charconv>
#include <exception>
#include <filesystem>
#include <iostream>
#include <stdexcept>
#include <string>
#include <string_view>

int main(int argc, char** argv) {
    try {
        unsigned int months = 12;
        std::filesystem::path save_path;
        for (int i = 1; i < argc; ++i) {
            const std::string_view argument{argv[i]};
            if (argument == "--months" && i + 1 < argc) {
                const std::string_view value{argv[++i]};
                const auto result = std::from_chars(value.data(), value.data() + value.size(), months);
                if (result.ec != std::errc{} || result.ptr != value.data() + value.size() || months > 100000) {
                    throw std::invalid_argument("--months must be an integer between 0 and 100000");
                }
            } else if (argument == "--save" && i + 1 < argc) {
                save_path = argv[++i];
            } else {
                throw std::invalid_argument("Usage: atlas_cli [--months N] [--save PATH]");
            }
        }
        atlas::backend::Simulation simulation{atlas::backend::make_demo_world()};
        for (unsigned int month = 0; month < months; ++month) {
            const auto decisions = simulation.advance_month();
            if (decisions.size() != simulation.state().countries.size()) {
                throw std::runtime_error("Each country must receive one decision per simulated month");
            }
        }
        if (!save_path.empty()) {
            atlas::database::SaveRepository repository{save_path};
            repository.save(simulation.state());
            if (repository.load() != simulation.state()) {
                throw std::runtime_error("Save verification failed");
            }
        }
        std::cout << "Atlas of Influence | synthetic engineering fixture\n"
                  << "Simulated months: " << simulation.state().month
                  << " | Countries: " << simulation.state().countries.size() << '\n';
        return 0;
    } catch (const std::exception& error) {
        std::cerr << "Atlas: " << error.what() << '\n';
        return 1;
    }
}
