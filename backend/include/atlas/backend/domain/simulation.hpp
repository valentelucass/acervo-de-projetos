#pragma once

#include "atlas/backend/domain/world.hpp"

#include <cstdint>
#include <string>
#include <string_view>
#include <vector>

namespace atlas::backend {

enum class Policy { Education, Health, FiscalStabilization, Development };

[[nodiscard]] std::string_view policy_name(Policy policy) noexcept;

struct PolicyOption {
    Policy policy;
    double cost{};
    bool available{};
    std::string reason;
    std::string description;
};

struct Decision {
    std::string country_code;
    std::string action;
    std::string reason;
    double utility{};
    double cost{};
    bool player_selected{};

    bool operator==(const Decision &) const = default;
};

class Simulation {
  public:
    explicit Simulation(WorldState initial_state);

    [[nodiscard]] const WorldState &state() const noexcept;
    // Advances exactly one simulated month, independently of rendering and wall time.
    [[nodiscard]] std::vector<Decision> advance_month();
    [[nodiscard]] std::vector<PolicyOption> policy_options(std::string_view country_code) const;
    [[nodiscard]] std::vector<MinisterCandidate> minister_candidates(
        std::string_view country_code, std::string_view ministry) const;
    void appoint_minister(std::string_view country_code, std::string_view ministry,
                         std::string_view candidate, std::uint64_t expected_month,
                         std::uint64_t expected_revision);
    void dismiss_minister(std::string_view country_code, std::string_view ministry,
                         std::uint64_t expected_month, std::uint64_t expected_revision);
    // Replaces one country's AI choice and advances the entire world by one month.
    // Invalid, unavailable or stale choices leave the complete world unchanged.
    [[nodiscard]] std::vector<Decision> apply_policy(std::string_view country_code, Policy policy,
                                                     std::uint64_t expected_month);

  private:
    WorldState world_;
};

} // namespace atlas::backend
