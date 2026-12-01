#pragma once

#include "atlas/backend/domain/cabinet.hpp"

#include <array>
#include <cstddef>
#include <cstdint>
#include <string>
#include <vector>

namespace atlas::backend {

enum class CountryProfile {
    GlobalPower = 0,
    Developed = 1,
    RegionalPower = 2,
    SmallerState = 3
};

enum class Balance {
    EconomicStability,
    FiscalSustainability,
    LivingConditions,
    PublicHealth,
    PublicSafety,
    SocialCohesion,
    Governability,
    Count
};

inline constexpr std::size_t balance_count = static_cast<std::size_t>(Balance::Count);
inline constexpr std::size_t workforce_group_count = 3;

struct Country {
    std::string code;
    std::string name;
    CountryProfile profile{CountryProfile::SmallerState};
    std::uint64_t population{};
    std::array<double, balance_count> balances{};
    double treasury{};
    // Basic, technical and higher qualification among the workforce, summing to one.
    std::array<double, workforce_group_count> workforce_shares{};
    CabinetState cabinet{};

    bool operator==(const Country&) const = default;
};

struct MemoryEvent {
    std::uint64_t id{};
    std::string actor;
    std::string target;
    // "state", "government" or "leader"; a leadership change is not a history reset.
    std::string scope;
    std::string kind;
    std::uint64_t month{};
    // Signed narrative impact: negative or positive, within [-100, 100].
    int severity{};
    bool ongoing{};
    std::string leader_id;

    bool operator==(const MemoryEvent&) const = default;
};

struct WorldState {
    std::uint64_t seed{};
    std::uint64_t month{};
    std::vector<Country> countries;
    std::vector<MemoryEvent> memory;

    bool operator==(const WorldState&) const = default;
};

// Every number is a synthetic fixture for engineering, never a real-world rating.
[[nodiscard]] WorldState make_demo_world();

// Throws std::invalid_argument when a world cannot be simulated or persisted safely.
void validate_world(const WorldState& world);

} // namespace atlas::backend
