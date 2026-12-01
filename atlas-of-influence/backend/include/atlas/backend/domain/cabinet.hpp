#pragma once

#include <array>
#include <cstddef>
#include <cstdint>
#include <string>
#include <string_view>
#include <vector>

namespace atlas::backend {

inline constexpr std::size_t ministry_count = 9;

struct MinisterAppointment {
    // Empty means vacant. A minister has no automatic end date.
    std::string candidate_id;
    std::uint64_t appointed_month{};
    bool operator==(const MinisterAppointment&) const = default;
};

struct CabinetState {
    std::uint64_t revision{};
    std::array<MinisterAppointment, ministry_count> appointments{};
    bool operator==(const CabinetState&) const = default;
};

struct CabinetEffects {
    // Same stable order as Balance; checked at compile time in cabinet.cpp.
    std::array<double, 7> balances{};
    double treasury{};
    bool operator==(const CabinetEffects&) const = default;
};

struct CabinetActionOption {
    double cost{};
    std::array<double, 7> balance_effects{};
    bool available{};
    std::string reason;
};

struct MinisterCandidate {
    std::string id;
    std::string name;
    std::string portrait_key;
    std::string style;
    std::string description;
    std::string trade_off;
    CabinetEffects monthly_effects;
    CabinetActionOption appointment;
};

struct MinisterProblem {
    std::string id;
    std::string title;
    std::string description;
    std::string severity;
    CabinetEffects monthly_effects;
};

struct Country;

[[nodiscard]] std::string_view ministry_id(std::size_t index);
[[nodiscard]] std::string_view ministry_name(std::size_t index);
[[nodiscard]] std::size_t ministry_index(std::string_view id);
[[nodiscard]] std::vector<MinisterCandidate> cabinet_candidates(
    const Country& country, std::size_t ministry);
[[nodiscard]] std::vector<MinisterProblem> minister_problems(
    const Country& country, std::size_t ministry, std::uint64_t month);
[[nodiscard]] CabinetActionOption cabinet_dismissal(const Country& country, std::size_t ministry);
[[nodiscard]] CabinetEffects cabinet_monthly_effects(const Country& country, std::uint64_t month);
void validate_cabinet(const Country& country, std::uint64_t month);
void appoint_minister(Country& country, std::string_view ministry, std::string_view candidate,
                     std::uint64_t month, std::uint64_t expected_revision);
void dismiss_minister(Country& country, std::string_view ministry, std::uint64_t expected_revision);
// Applies the next monthly effects, after the month's policy spending. No replacement or expiry.
void advance_cabinet_month(Country& country, std::uint64_t month);

} // namespace atlas::backend
