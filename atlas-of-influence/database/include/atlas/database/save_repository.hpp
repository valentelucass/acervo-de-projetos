#pragma once

#include "atlas/backend/domain/world.hpp"

#include <filesystem>
#include <memory>

namespace atlas::database {

// Owns one local SQLite connection. Saves are complete, transactional snapshots.
// Callers choose the save path; the domain never accesses the filesystem.
class SaveRepository {
public:
    explicit SaveRepository(const std::filesystem::path& path);
    ~SaveRepository();

    SaveRepository(const SaveRepository&) = delete;
    SaveRepository& operator=(const SaveRepository&) = delete;
    SaveRepository(SaveRepository&&) noexcept;
    SaveRepository& operator=(SaveRepository&&) noexcept;

    void save(const backend::WorldState& world);
    // Throws std::runtime_error when the database has no complete snapshot.
    [[nodiscard]] backend::WorldState load() const;

private:
    struct Impl;
    std::unique_ptr<Impl> impl_;
};

} // namespace atlas::database
