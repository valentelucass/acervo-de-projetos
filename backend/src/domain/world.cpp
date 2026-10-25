#include "atlas/backend/domain/world.hpp"

#include <cmath>
#include <stdexcept>
#include <unordered_set>

namespace atlas::backend {
namespace {

[[nodiscard]] bool valid_profile(CountryProfile profile) noexcept {
    switch (profile) {
    case CountryProfile::GlobalPower:
    case CountryProfile::Developed:
    case CountryProfile::RegionalPower:
    case CountryProfile::SmallerState:
        return true;
    }
    return false;
}

void require(bool condition, const std::string& message) {
    if (!condition) {
        throw std::invalid_argument(message);
    }
}

} // namespace

WorldState make_demo_world() {
    // Deliberately synthetic population, money, qualification and scores.
    // These four named countries exercise the architecture, not geopolitical claims.
    WorldState world{
        .seed = 20261021,
        .month = 0,
        .countries = {
            {"BRA", "Brazil", CountryProfile::RegionalPower, 12'000'000,
             {55.0, 48.0, 52.0, 58.0, 50.0, 54.0, 60.0}, 36.0,
             {0.60, 0.25, 0.15}},
            {"USA", "United States", CountryProfile::GlobalPower, 18'000'000,
             {72.0, 45.0, 68.0, 50.0, 65.0, 44.0, 58.0}, 48.0,
             {0.40, 0.35, 0.25}},
            {"CAN", "Canada", CountryProfile::Developed, 6'000'000,
             {70.0, 62.0, 72.0, 74.0, 78.0, 68.0, 72.0}, 24.0,
             {0.35, 0.35, 0.30}},
            {"CUB", "Cuba", CountryProfile::SmallerState, 3'000'000,
             {42.0, 40.0, 46.0, 60.0, 58.0, 55.0, 50.0}, 12.0,
             {0.55, 0.30, 0.15}}
        },
        .memory = {}
    };
    validate_world(world);
    return world;
}

void validate_world(const WorldState& world) {
    require(!world.countries.empty(), "A world needs at least one country.");
    std::unordered_set<std::string> country_codes;
    country_codes.reserve(world.countries.size());

    for (const auto& country : world.countries) {
        require(!country.code.empty(), "Country code must not be empty.");
        require(country_codes.insert(country.code).second,
                "Country code must be unique: " + country.code);
        require(!country.name.empty(), "Country name must not be empty: " + country.code);
        require(valid_profile(country.profile), "Unknown country profile: " + country.code);
        require(country.population > 0, "Population must be positive: " + country.code);
        require(std::isfinite(country.treasury) && country.treasury >= 0.0,
                "Treasury must be finite and nonnegative: " + country.code);

        for (const double value : country.balances) {
            require(std::isfinite(value) && value >= 0.0 && value <= 100.0,
                    "Balances must be finite and within [0, 100]: " + country.code);
        }

        double total = 0.0;
        for (const double share : country.workforce_shares) {
            require(std::isfinite(share) && share >= 0.0 && share <= 1.0,
                    "Workforce shares must be finite and within [0, 1]: " + country.code);
            total += share;
        }
        require(std::abs(total - 1.0) <= 1e-9,
                "Workforce shares must sum to one: " + country.code);
        validate_cabinet(country, world.month);
    }

    std::unordered_set<std::uint64_t> memory_ids;
    memory_ids.reserve(world.memory.size());
    for (const auto& event : world.memory) {
        require(event.id != 0 && memory_ids.insert(event.id).second,
                "Memory event IDs must be nonzero and unique.");
        require(country_codes.contains(event.actor) && country_codes.contains(event.target),
                "Memory participants must reference countries in this world.");
        require(event.scope == "state" || event.scope == "government" || event.scope == "leader",
                "Memory scope must be state, government or leader.");
        require(!event.kind.empty(), "Memory event kind must not be empty.");
        require(event.month <= world.month, "Memory event cannot originate in the future.");
        require(event.severity >= -100 && event.severity <= 100,
                "Memory severity must be within [-100, 100].");
        require(event.scope != "leader" || !event.leader_id.empty(),
                "Leader-scoped memory needs a leader ID.");
    }
}

} // namespace atlas::backend
