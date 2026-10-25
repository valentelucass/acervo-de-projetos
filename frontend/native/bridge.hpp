#pragma once

#include "atlas/backend/domain/simulation.hpp"

#include <filesystem>
#include <string>
#include <string_view>
#include <vector>

namespace atlas::desktop {

// Trusted C++ composition supplies the save path. JavaScript cannot choose paths.
class CommandBridge {
public:
    explicit CommandBridge(std::filesystem::path save_path, bool persistence_enabled = true);

    // webview serializes JS function arguments as an array containing one request.
    // Always returns the versioned JSON success/error envelope for expected errors.
    [[nodiscard]] std::string dispatch(std::string_view arguments);

private:
    backend::Simulation simulation_{backend::make_demo_world()};
    std::vector<backend::Decision> decisions_;
    std::filesystem::path save_path_;
    bool persistence_enabled_;
};

} // namespace atlas::desktop
