#include "atlas/backend/domain/simulation.hpp"
#include "atlas/database/save_repository.hpp"

#include <sqlite3.h>

#include <filesystem>
#include <fstream>
#include <functional>
#include <iostream>
#include <limits>
#include <memory>
#include <random>
#include <stdexcept>
#include <string>
#include <utility>

namespace {

void require(bool condition, const std::string& message) {
    if (!condition) {
        throw std::runtime_error(message);
    }
}

template <typename Exception = std::exception, typename Operation>
void require_throws(Operation&& operation, const std::string& message) {
    try {
        std::forward<Operation>(operation)();
    } catch (const Exception&) {
        return;
    }
    throw std::runtime_error(message);
}

class TemporaryDirectory {
public:
    TemporaryDirectory() {
        std::random_device source;
        const auto temporary_root = std::filesystem::temp_directory_path();
        for (int attempt = 0; attempt < 32; ++attempt) {
            path_ = temporary_root / ("atlas-save-tests-" + std::to_string(source()) +
                                      "-" + std::to_string(source()));
            if (std::filesystem::create_directory(path_)) {
                return;
            }
        }
        throw std::runtime_error("Could not create an isolated test directory");
    }

    ~TemporaryDirectory() {
        // Only this test's own regular files; no recursive deletion or user saves.
        std::error_code ignored;
        for (std::filesystem::directory_iterator it(path_, ignored), end;
             !ignored && it != end; it.increment(ignored)) {
            if (it->is_regular_file(ignored)) {
                std::filesystem::remove(it->path(), ignored);
            }
        }
        std::filesystem::remove(path_, ignored);
    }

    [[nodiscard]] std::filesystem::path file(const std::filesystem::path& name) const {
        return path_ / name;
    }

private:
    std::filesystem::path path_;
};

struct ConnectionCloser {
    void operator()(sqlite3* db) const noexcept {
        if (db != nullptr) {
            sqlite3_close_v2(db);
        }
    }
};

void external_sql(const std::filesystem::path& path, const char* sql) {
    const auto filename = path.u8string();
    sqlite3* raw = nullptr;
    const auto result = sqlite3_open_v2(reinterpret_cast<const char*>(filename.c_str()),
                                       &raw, SQLITE_OPEN_READWRITE | SQLITE_OPEN_CREATE,
                                       nullptr);
    std::unique_ptr<sqlite3, ConnectionCloser> db(raw);
    require(result == SQLITE_OK, "Opening fixture database failed");
    if (sqlite3_exec(db.get(), sql, nullptr, nullptr, nullptr) != SQLITE_OK) {
        throw std::runtime_error(std::string("Fixture SQL failed: ") + sqlite3_errmsg(db.get()));
    }
}

void empty_database_has_no_snapshot(const TemporaryDirectory& files) {
    atlas::database::SaveRepository repository(files.file("empty.sqlite3"));
    require_throws<std::runtime_error>([&] { static_cast<void>(repository.load()); },
                                        "An empty database must not invent a snapshot");
}

void round_trip_preserves_entire_world(const TemporaryDirectory& files) {
    auto initial = atlas::backend::make_demo_world();
    initial.seed = std::numeric_limits<std::uint64_t>::max();
    initial.countries.at(0).name = "País de demonstração — São Paulo";
    initial.countries.at(0).population = std::numeric_limits<std::uint64_t>::max();
    atlas::backend::Simulation simulation(std::move(initial));
    for (int month = 0; month < 12; ++month) {
        static_cast<void>(simulation.advance_month());
    }
    auto snapshot = simulation.state();
    snapshot.month = std::numeric_limits<std::uint64_t>::max();
    snapshot.memory = {
        {1, "BRA", "USA", "state", "synthetic_treaty", 2, 40, true, ""},
        {2, "USA", "BRA", "government", "synthetic_policy", 3, -20, false, ""},
        {std::numeric_limits<std::uint64_t>::max(), "CAN", "CUB", "leader",
         "synthetic_statement", 4, -5, false, "fixture-leader"}
    };
    const auto path = files.file(std::filesystem::path(u8"partida-educação.sqlite3"));
    {
        atlas::database::SaveRepository repository(path);
        repository.save(snapshot);
        require(repository.load() == snapshot, "Round-trip must preserve every field and order");
    }
    atlas::database::SaveRepository reopened(path);
    require(reopened.load() == snapshot, "Snapshot must survive a connection restart");
}

void failed_save_preserves_previous_snapshot(const TemporaryDirectory& files) {
    const auto path = files.file("rollback.sqlite3");
    atlas::database::SaveRepository repository(path);
    const auto original = atlas::backend::make_demo_world();
    repository.save(original);

    auto invalid = original;
    invalid.countries.at(0).treasury = -1.0;
    require_throws<std::invalid_argument>([&] { repository.save(invalid); },
                                         "Invalid domain data must be rejected");
    require(repository.load() == original, "Validation failure must preserve the last save");

    external_sql(path,
        "CREATE TRIGGER fixture_failure BEFORE INSERT ON countries "
        "WHEN NEW.code='CAN' BEGIN SELECT RAISE(ABORT,'simulated storage failure'); END;");
    auto replacement = original;
    replacement.month = 1;
    replacement.countries.at(0).treasury += 1.0;
    require_throws<std::runtime_error>([&] { repository.save(replacement); },
                                        "A storage failure must interrupt the save");
    require(repository.load() == original,
            "A mid-write storage failure must roll back deletes and partial inserts");
    external_sql(path, "DROP TRIGGER fixture_failure;");
    repository.save(replacement);
    require(repository.load() == replacement, "Repository must remain usable after rollback");
}

void incompatible_databases_are_preserved(const TemporaryDirectory& files) {
    const auto future_path = files.file("future.sqlite3");
    {
        atlas::database::SaveRepository repository(future_path);
        repository.save(atlas::backend::make_demo_world());
    }
    external_sql(future_path, "PRAGMA user_version=3;");
    const auto future_size = std::filesystem::file_size(future_path);
    require_throws<std::runtime_error>([&] {
        const atlas::database::SaveRepository repository(future_path);
    }, "A future schema must require an explicit migration");
    require(std::filesystem::file_size(future_path) == future_size,
            "Rejecting a future schema must not recreate its database");

    const auto foreign_path = files.file("foreign.sqlite3");
    external_sql(foreign_path, "CREATE TABLE unrelated(value TEXT); INSERT INTO unrelated VALUES('keep');");
    require_throws<std::runtime_error>([&] {
        const atlas::database::SaveRepository repository(foreign_path);
    }, "An unrelated database must not be repurposed as a save");
    // This remains possible only if the repository did not replace the unrelated schema.
    external_sql(foreign_path, "INSERT INTO unrelated VALUES('still here');");

    const auto invalid_path = files.file("not-a-database.sqlite3");
    {
        std::ofstream output(invalid_path, std::ios::binary);
        output << "This is not an SQLite database.";
    }
    const auto invalid_size = std::filesystem::file_size(invalid_path);
    require_throws<std::runtime_error>([&] {
        const atlas::database::SaveRepository repository(invalid_path);
    }, "A non-SQLite file must be rejected");
    require(std::filesystem::file_size(invalid_path) == invalid_size,
            "Rejecting an invalid file must preserve it");
}

void cabinet_roundtrip_and_legacy_migration(const TemporaryDirectory& files) {
    const auto legacy_path = files.file("legacy-v1.sqlite3");
    const auto legacy_world = atlas::backend::make_demo_world();
    {
        atlas::database::SaveRepository repository(legacy_path);
        repository.save(legacy_world);
    }
    // Recreate the exact v1 shape: campaign fields exist; cabinet tables do not.
    external_sql(legacy_path,
        "DROP TABLE cabinet_appointments; DROP TABLE cabinet_meta; PRAGMA user_version=1;");
    {
        atlas::database::SaveRepository upgraded(legacy_path);
        require(upgraded.load() == legacy_world,
                "A v1 campaign did not migrate to an empty cabinet without changing its values");
    }
    atlas::backend::Simulation simulation(legacy_world);
    simulation.appoint_minister("BRA", "health", "BRA-health-social", 0, 0);
    simulation.appoint_minister("CAN", "finance", "CAN-finance-fiscal", 0, 0);
    for (int month = 0; month < 12; ++month) static_cast<void>(simulation.advance_month());
    const auto cabinet_path = files.file("cabinet-v2.sqlite3");
    {
        atlas::database::SaveRepository repository(cabinet_path);
        repository.save(simulation.state());
    }
    atlas::database::SaveRepository reopened(cabinet_path);
    require(reopened.load() == simulation.state(), "Cabinet identities, tenure or revisions were lost on reopening");
    atlas::backend::Simulation restored(reopened.load());
    require(simulation.advance_month() == restored.advance_month() && simulation.state() == restored.state(),
            "Save/load changed the next cabinet effects or policy choices");
    const auto before_failure = reopened.load();
    external_sql(cabinet_path,
        "CREATE TRIGGER cabinet_fixture_failure BEFORE INSERT ON cabinet_appointments "
        "BEGIN SELECT RAISE(ABORT,'simulated cabinet write failure'); END;");
    require_throws([&] { reopened.save(simulation.state()); }, "A cabinet storage failure was ignored");
    require(reopened.load() == before_failure, "A cabinet write failure did not roll back the complete campaign");
    external_sql(cabinet_path, "DROP TRIGGER cabinet_fixture_failure;");
    external_sql(cabinet_path,
        "UPDATE cabinet_appointments SET candidate_id='USA-health-social' WHERE country_code='BRA';");
    require_throws([&] { static_cast<void>(reopened.load()); }, "A mismatched cabinet identity in a save was accepted");

    const auto edge_path = files.file("cabinet-uint64.sqlite3");
    auto edge = legacy_world;
    edge.month = std::numeric_limits<std::uint64_t>::max();
    edge.countries[0].cabinet.revision = std::numeric_limits<std::uint64_t>::max();
    edge.countries[0].cabinet.appointments[0] = {"BRA-economy-technical", edge.month};
    atlas::database::SaveRepository edge_repository(edge_path);
    edge_repository.save(edge);
    require(edge_repository.load() == edge, "Cabinet uint64 fields lost precision in persistence");
}

} // namespace

int main() {
    try {
        const TemporaryDirectory files;
        empty_database_has_no_snapshot(files);
        round_trip_preserves_entire_world(files);
        failed_save_preserves_previous_snapshot(files);
        incompatible_databases_are_preserved(files);
        cabinet_roundtrip_and_legacy_migration(files);
        std::cout << "database: empty save, full round-trip, rollback and compatibility passed\n";
        return 0;
    } catch (const std::exception& error) {
        std::cerr << "database test failure: " << error.what() << '\n';
        return 1;
    }
}
