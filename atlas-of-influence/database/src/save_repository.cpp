#include "atlas/database/save_repository.hpp"
#include "atlas/database/schema.hpp"

#include <sqlite3.h>

#include <algorithm>
#include <charconv>
#include <cstdint>
#include <limits>
#include <stdexcept>
#include <string>
#include <string_view>
#include <system_error>
#include <utility>

namespace atlas::database {
namespace {

constexpr int supported_schema = 2;
constexpr int application_id = 1095715121;

// The v1 SQL column order and stored profile values are a fixed save format.
// Domain changes here require an explicit schema/mapping review.
static_assert(backend::balance_count == 7, "Save schema v1 requires seven balances");
static_assert(backend::workforce_group_count == 3, "Save schema v1 requires three workforce groups");
static_assert(backend::ministry_count == 9, "Save schema v2 requires nine ministry slots");
static_assert(static_cast<int>(backend::CountryProfile::GlobalPower) == 0 &&
              static_cast<int>(backend::CountryProfile::Developed) == 1 &&
              static_cast<int>(backend::CountryProfile::RegionalPower) == 2 &&
              static_cast<int>(backend::CountryProfile::SmallerState) == 3,
              "Save schema v1 requires stable country profile values");

struct DatabaseCloser {
    void operator()(sqlite3* db) const noexcept {
        if (db != nullptr) {
            sqlite3_close_v2(db);
        }
    }
};

struct StatementFinalizer {
    void operator()(sqlite3_stmt* statement) const noexcept {
        if (statement != nullptr) {
            sqlite3_finalize(statement);
        }
    }
};

using DatabaseHandle = std::unique_ptr<sqlite3, DatabaseCloser>;
using StatementHandle = std::unique_ptr<sqlite3_stmt, StatementFinalizer>;

[[noreturn]] void fail(sqlite3* db, std::string_view operation) {
    throw std::runtime_error(std::string(operation) + ": " + sqlite3_errmsg(db));
}

void execute(sqlite3* db, const char* sql) {
    if (sqlite3_exec(db, sql, nullptr, nullptr, nullptr) != SQLITE_OK) {
        fail(db, "SQLite operation failed");
    }
}

class Transaction {
public:
    Transaction(sqlite3* db, bool write) : db_(db) {
        execute(db_, write ? "BEGIN IMMEDIATE" : "BEGIN");
    }

    ~Transaction() {
        if (!committed_) {
            // Rollback must not mask the exception that interrupted the save.
            sqlite3_exec(db_, "ROLLBACK", nullptr, nullptr, nullptr);
        }
    }

    Transaction(const Transaction&) = delete;
    Transaction& operator=(const Transaction&) = delete;

    void commit() {
        execute(db_, "COMMIT");
        committed_ = true;
    }

private:
    sqlite3* db_{}; // Non-owning; the repository outlives its transactions.
    bool committed_{};
};

class Statement {
public:
    Statement(sqlite3* db, const char* sql) : db_(db) {
        sqlite3_stmt* raw = nullptr;
        const int result = sqlite3_prepare_v3(db_, sql, -1, SQLITE_PREPARE_PERSISTENT,
                                             &raw, nullptr);
        handle_.reset(raw);
        if (result != SQLITE_OK) {
            fail(db_, "Preparing SQLite statement failed");
        }
    }

    void text(int index, const std::string& value) {
        if (value.size() > static_cast<std::size_t>(std::numeric_limits<int>::max())) {
            throw std::length_error("Save field exceeds SQLite binding limit");
        }
        check(sqlite3_bind_text(handle_.get(), index, value.data(),
                               static_cast<int>(value.size()), SQLITE_TRANSIENT));
    }

    void unsigned_integer(int index, std::uint64_t value) {
        text(index, std::to_string(value));
    }

    void integer(int index, sqlite3_int64 value) {
        check(sqlite3_bind_int64(handle_.get(), index, value));
    }

    void number(int index, double value) {
        check(sqlite3_bind_double(handle_.get(), index, value));
    }

    [[nodiscard]] bool row() {
        const int result = sqlite3_step(handle_.get());
        if (result == SQLITE_ROW) {
            return true;
        }
        if (result == SQLITE_DONE) {
            return false;
        }
        fail(db_, "Reading SQLite row failed");
    }

    void write() {
        if (sqlite3_step(handle_.get()) != SQLITE_DONE) {
            fail(db_, "Writing SQLite row failed");
        }
    }

    void reset() {
        check(sqlite3_reset(handle_.get()));
        check(sqlite3_clear_bindings(handle_.get()));
    }

    [[nodiscard]] std::string text(int column) const {
        if (sqlite3_column_type(handle_.get(), column) != SQLITE_TEXT) {
            throw std::runtime_error("Save contains a non-text field");
        }
        const auto* value = sqlite3_column_text(handle_.get(), column);
        const int bytes = sqlite3_column_bytes(handle_.get(), column);
        return std::string(reinterpret_cast<const char*>(value),
                           static_cast<std::size_t>(bytes));
    }

    [[nodiscard]] std::uint64_t unsigned_integer(int column) const {
        const auto value = text(column);
        std::uint64_t parsed{};
        const auto result = std::from_chars(value.data(), value.data() + value.size(), parsed);
        if (result.ec != std::errc{} || result.ptr != value.data() + value.size()) {
            throw std::runtime_error("Save contains an invalid unsigned integer");
        }
        return parsed;
    }

    [[nodiscard]] sqlite3_int64 integer(int column) const {
        if (sqlite3_column_type(handle_.get(), column) != SQLITE_INTEGER) {
            throw std::runtime_error("Save contains a non-integer field");
        }
        return sqlite3_column_int64(handle_.get(), column);
    }

    [[nodiscard]] double number(int column) const {
        const int type = sqlite3_column_type(handle_.get(), column);
        if (type != SQLITE_INTEGER && type != SQLITE_FLOAT) {
            throw std::runtime_error("Save contains a non-numeric field");
        }
        return sqlite3_column_double(handle_.get(), column);
    }

private:
    void check(int result) const {
        if (result != SQLITE_OK) {
            fail(db_, "Binding/resetting SQLite statement failed");
        }
    }

    sqlite3* db_{}; // Non-owning; statements are scoped inside the connection lifetime.
    StatementHandle handle_;
};

[[nodiscard]] sqlite3_int64 scalar(sqlite3* db, const char* sql) {
    Statement statement(db, sql);
    if (!statement.row()) {
        throw std::runtime_error("SQLite schema query returned no row");
    }
    return statement.integer(0);
}

[[nodiscard]] sqlite3_int64 ordinal(std::size_t index) {
    if (index > static_cast<std::size_t>(std::numeric_limits<sqlite3_int64>::max())) {
        throw std::length_error("Save has too many records");
    }
    return static_cast<sqlite3_int64>(index);
}

constexpr const char* select_countries =
    "SELECT code,name,profile,population,treasury,economic_stability,"
    "fiscal_sustainability,living_conditions,public_health,public_safety,"
    "social_cohesion,governability,workforce_basic,workforce_technical,"
    "workforce_higher FROM countries ORDER BY ordinal";

constexpr const char* select_memory =
    "SELECT event_id,actor,target,scope,kind,month,severity,ongoing,leader_id "
    "FROM diplomatic_memory ORDER BY ordinal";

void prepare_schema(sqlite3* db) {
    const auto version = scalar(db, "PRAGMA user_version");
    const auto owner = scalar(db, "PRAGMA application_id");
    if (version == 0 && owner == 0) {
        const auto objects = scalar(db,
            "SELECT count(*) FROM sqlite_schema WHERE name NOT LIKE 'sqlite_%'");
        if (objects != 0) {
            throw std::runtime_error("Refusing to initialize an unknown non-empty database");
        }
        Transaction transaction(db, true);
        const std::string schema(detail::initial_schema);
        execute(db, schema.c_str());
        transaction.commit();
    } else if ((version != 1 && version != supported_schema) || owner != application_id) {
        throw std::runtime_error("Unsupported Atlas save schema or database application ID");
    }

    // Prepare without stepping: verify expected columns without reading or modifying a save.
    const Statement metadata(db, "SELECT seed,month FROM save_meta WHERE singleton=1");
    const Statement countries(db, select_countries);
    const Statement memory(db, select_memory);
    execute(db, "PRAGMA foreign_keys=ON");
    if (version != supported_schema) {
        Transaction transaction(db, true);
        const std::string migration(detail::cabinet_migration);
        execute(db, migration.c_str());
        transaction.commit();
    }
    const Statement cabinet_meta(db, "SELECT country_code,revision FROM cabinet_meta");
    const Statement cabinet_appointments(db,
        "SELECT country_code,ministry,candidate_id,appointed_month FROM cabinet_appointments");
}

} // namespace

struct SaveRepository::Impl {
    explicit Impl(const std::filesystem::path& path) {
        if (path.empty()) {
            throw std::invalid_argument("Save path must not be empty");
        }
        if (!path.parent_path().empty()) {
            std::filesystem::create_directories(path.parent_path());
        }
        const auto filename = path.u8string();
        sqlite3* raw = nullptr;
        const int result = sqlite3_open_v2(reinterpret_cast<const char*>(filename.c_str()),
                                          &raw, SQLITE_OPEN_READWRITE | SQLITE_OPEN_CREATE |
                                                    SQLITE_OPEN_FULLMUTEX, nullptr);
        handle.reset(raw);
        if (result != SQLITE_OK) {
            if (handle) {
                fail(handle.get(), "Opening save database failed");
            }
            throw std::runtime_error("Opening save database failed: no SQLite handle");
        }
        sqlite3_extended_result_codes(handle.get(), 1);
        if (sqlite3_busy_timeout(handle.get(), 3000) != SQLITE_OK) {
            fail(handle.get(), "Setting save timeout failed");
        }
        prepare_schema(handle.get());
    }

    DatabaseHandle handle;
};

SaveRepository::SaveRepository(const std::filesystem::path& path)
    : impl_(std::make_unique<Impl>(path)) {}

SaveRepository::~SaveRepository() = default;
SaveRepository::SaveRepository(SaveRepository&&) noexcept = default;
SaveRepository& SaveRepository::operator=(SaveRepository&&) noexcept = default;

void SaveRepository::save(const backend::WorldState& world) {
    if (!impl_) {
        throw std::logic_error("SaveRepository was moved from");
    }
    backend::validate_world(world);
    sqlite3* db = impl_->handle.get();
    Transaction transaction(db, true);
    execute(db, "DELETE FROM cabinet_appointments; DELETE FROM cabinet_meta; "
                "DELETE FROM diplomatic_memory; DELETE FROM countries; DELETE FROM save_meta;");

    Statement metadata(db, "INSERT INTO save_meta(singleton,seed,month) VALUES(1,?,?)");
    metadata.unsigned_integer(1, world.seed);
    metadata.unsigned_integer(2, world.month);
    metadata.write();

    Statement countries(db,
        "INSERT INTO countries(ordinal,code,name,profile,population,treasury,"
        "economic_stability,fiscal_sustainability,living_conditions,public_health,"
        "public_safety,social_cohesion,governability,workforce_basic,workforce_technical,"
        "workforce_higher) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)");
    constexpr int balance_binding_start = 7;
    constexpr int workforce_binding_start = 14;
    for (std::size_t index = 0; index < world.countries.size(); ++index) {
        const auto& country = world.countries[index];
        countries.integer(1, ordinal(index));
        countries.text(2, country.code);
        countries.text(3, country.name);
        countries.integer(4, static_cast<int>(country.profile));
        countries.unsigned_integer(5, country.population);
        countries.number(6, country.treasury);
        for (std::size_t balance = 0; balance < backend::balance_count; ++balance) {
            countries.number(balance_binding_start + static_cast<int>(balance),
                             country.balances[balance]);
        }
        for (std::size_t group = 0; group < backend::workforce_group_count; ++group) {
            countries.number(workforce_binding_start + static_cast<int>(group),
                             country.workforce_shares[group]);
        }
        countries.write();
        countries.reset();
    }

    Statement cabinet_meta(db, "INSERT INTO cabinet_meta(country_code,revision) VALUES(?,?)");
    Statement cabinet_appointments(db,
        "INSERT INTO cabinet_appointments(country_code,ministry,candidate_id,appointed_month) VALUES(?,?,?,?)");
    for (const auto& country : world.countries) {
        cabinet_meta.text(1, country.code);
        cabinet_meta.unsigned_integer(2, country.cabinet.revision);
        cabinet_meta.write();
        cabinet_meta.reset();
        for (std::size_t ministry = 0; ministry < backend::ministry_count; ++ministry) {
            const auto& appointment = country.cabinet.appointments[ministry];
            if (appointment.candidate_id.empty()) continue;
            cabinet_appointments.text(1, country.code);
            cabinet_appointments.integer(2, ordinal(ministry));
            cabinet_appointments.text(3, appointment.candidate_id);
            cabinet_appointments.unsigned_integer(4, appointment.appointed_month);
            cabinet_appointments.write();
            cabinet_appointments.reset();
        }
    }

    Statement memory(db,
        "INSERT INTO diplomatic_memory(ordinal,event_id,actor,target,scope,kind,month,"
        "severity,ongoing,leader_id) VALUES(?,?,?,?,?,?,?,?,?,?)");
    for (std::size_t index = 0; index < world.memory.size(); ++index) {
        const auto& event = world.memory[index];
        memory.integer(1, ordinal(index));
        memory.unsigned_integer(2, event.id);
        memory.text(3, event.actor);
        memory.text(4, event.target);
        memory.text(5, event.scope);
        memory.text(6, event.kind);
        memory.unsigned_integer(7, event.month);
        memory.integer(8, event.severity);
        memory.integer(9, event.ongoing ? 1 : 0);
        memory.text(10, event.leader_id);
        memory.write();
        memory.reset();
    }
    transaction.commit();
}

backend::WorldState SaveRepository::load() const {
    if (!impl_) {
        throw std::logic_error("SaveRepository was moved from");
    }
    sqlite3* db = impl_->handle.get();
    Transaction transaction(db, false);
    backend::WorldState world;
    Statement metadata(db, "SELECT seed,month FROM save_meta WHERE singleton=1");
    if (!metadata.row()) {
        throw std::runtime_error("Save database contains no snapshot");
    }
    world.seed = metadata.unsigned_integer(0);
    world.month = metadata.unsigned_integer(1);

    Statement countries(db, select_countries);
    constexpr int balance_column_start = 5;
    constexpr int workforce_column_start = 12;
    while (countries.row()) {
        backend::Country country;
        country.code = countries.text(0);
        country.name = countries.text(1);
        const auto profile = countries.integer(2);
        if (profile < 0 || profile > 3) {
            throw std::runtime_error("Save contains an invalid country profile");
        }
        country.profile = static_cast<backend::CountryProfile>(profile);
        country.population = countries.unsigned_integer(3);
        country.treasury = countries.number(4);
        for (std::size_t balance = 0; balance < backend::balance_count; ++balance) {
            country.balances[balance] =
                countries.number(balance_column_start + static_cast<int>(balance));
        }
        for (std::size_t group = 0; group < backend::workforce_group_count; ++group) {
            country.workforce_shares[group] =
                countries.number(workforce_column_start + static_cast<int>(group));
        }
        world.countries.push_back(std::move(country));
    }

    const auto find_country = [&](const std::string& code) -> backend::Country& {
        const auto found = std::find_if(world.countries.begin(), world.countries.end(),
            [&](const auto& country) { return country.code == code; });
        if (found == world.countries.end()) throw std::runtime_error("Cabinet refers to an unknown country");
        return *found;
    };
    Statement cabinet_meta(db, "SELECT country_code,revision FROM cabinet_meta ORDER BY country_code");
    std::size_t cabinet_count = 0;
    while (cabinet_meta.row()) {
        find_country(cabinet_meta.text(0)).cabinet.revision = cabinet_meta.unsigned_integer(1);
        ++cabinet_count;
    }
    if (cabinet_count != world.countries.size()) throw std::runtime_error("Save is missing cabinet metadata");
    Statement cabinet_appointments(db,
        "SELECT country_code,ministry,candidate_id,appointed_month FROM cabinet_appointments ORDER BY country_code,ministry");
    while (cabinet_appointments.row()) {
        const auto ministry = cabinet_appointments.integer(1);
        if (ministry < 0 || ministry >= static_cast<sqlite3_int64>(backend::ministry_count))
            throw std::runtime_error("Save contains an invalid ministry");
        auto& country = find_country(cabinet_appointments.text(0));
        auto& appointment = country.cabinet.appointments[static_cast<std::size_t>(ministry)];
        appointment.candidate_id = cabinet_appointments.text(2);
        appointment.appointed_month = cabinet_appointments.unsigned_integer(3);
        if (appointment.candidate_id.empty()) throw std::runtime_error("Save contains an empty appointment");
    }

    Statement memory(db, select_memory);
    while (memory.row()) {
        backend::MemoryEvent event;
        event.id = memory.unsigned_integer(0);
        event.actor = memory.text(1);
        event.target = memory.text(2);
        event.scope = memory.text(3);
        event.kind = memory.text(4);
        event.month = memory.unsigned_integer(5);
        const auto severity = memory.integer(6);
        const auto ongoing = memory.integer(7);
        if (severity < -100 || severity > 100 || (ongoing != 0 && ongoing != 1)) {
            throw std::runtime_error("Save contains invalid diplomatic memory values");
        }
        event.severity = static_cast<int>(severity);
        event.ongoing = ongoing == 1;
        event.leader_id = memory.text(8);
        world.memory.push_back(std::move(event));
    }
    backend::validate_world(world);
    transaction.commit();
    return world;
}

} // namespace atlas::database
