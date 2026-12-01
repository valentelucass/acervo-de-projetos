#include "atlas/backend/domain/simulation.hpp"

#include <algorithm>
#include <array>
#include <cmath>
#include <limits>
#include <optional>
#include <stdexcept>
#include <utility>

namespace atlas::backend {

std::string_view policy_name(Policy policy) noexcept {
    switch (policy) {
    case Policy::Education:
        return "education";
    case Policy::Health:
        return "health";
    case Policy::FiscalStabilization:
        return "fiscal_stabilization";
    case Policy::Development:
        return "development";
    }
    return {};
}

namespace {

struct Candidate {
    std::optional<Policy> policy; // No investment represents the AI's wait choice.
    const char *reason;
    double cost;
    double utility;
};

struct PlayerChoice {
    std::size_t country_index;
    Candidate candidate;
};

[[nodiscard]] double balance(const Country &country, Balance item) noexcept {
    return country.balances[static_cast<std::size_t>(item)];
}

[[nodiscard]] double profile_weight(CountryProfile profile, Policy policy) noexcept {
    switch (profile) {
    case CountryProfile::GlobalPower:
        return policy == Policy::Development ? 1.10 : 1.0;
    case CountryProfile::Developed:
        return policy == Policy::Health ? 1.10 : 1.0;
    case CountryProfile::RegionalPower:
        return policy == Policy::Education ? 1.10 : 1.0;
    case CountryProfile::SmallerState:
        return policy == Policy::FiscalStabilization ? 1.10 : 1.0;
    }
    return 1.0;
}

[[nodiscard]] std::array<Candidate, 4> policy_candidates(const Country &country) noexcept {
    const double economic_need = 100.0 - balance(country, Balance::EconomicStability);
    const double living_need = 100.0 - balance(country, Balance::LivingConditions);
    const double health_need = 100.0 - balance(country, Balance::PublicHealth);
    const double fiscal_need = 100.0 - balance(country, Balance::FiscalSustainability);

    // Declaration order is the stable tie-break. Utilities are illustrative tuning,
    // not a calibrated economic model or a scientific assessment of a government.
    std::array<Candidate, 4> candidates{
        {{Policy::Education,
          "Fund existing training capacity to gradually improve workforce qualification.", 4.0,
          country.workforce_shares[0] * 40.0 + living_need * 0.25 + economic_need * 0.20},
         {Policy::Health,
          "Improve public health because unmet care needs outweigh the other viable priorities.",
          3.0, health_need * 1.20},
         {Policy::FiscalStabilization,
          "Fund fiscal administration to improve sustainability while preserving the budget "
          "constraint.",
          2.0, fiscal_need * 1.10 + economic_need * 0.10},
         {Policy::Development,
          "Address economic and living-condition needs through a small development programme.", 5.0,
          economic_need * 0.60 + living_need * 0.60}}};
    for (auto &candidate : candidates) {
        candidate.utility = std::clamp(
            candidate.utility * profile_weight(country.profile, *candidate.policy), 0.0, 100.0);
    }
    return candidates;
}

[[nodiscard]] Candidate choose_action(const Country &country) noexcept {
    Candidate best{std::nullopt,
                   "Preserve resources; no affordable investment has sufficient utility.", 0.0,
                   0.5};
    for (const auto &candidate : policy_candidates(country)) {
        if (candidate.cost > country.treasury) {
            continue;
        }
        if (candidate.utility > best.utility) {
            best = candidate;
        }
    }
    return best;
}

[[nodiscard]] double education_transfer(const Country &country) noexcept {
    const auto &shares = country.workforce_shares;
    return std::min({0.002, shares[0], 2.0 * (1.0 - shares[1]), 2.0 * (1.0 - shares[2])});
}

[[nodiscard]] bool has_useful_effect(const Country &country, Policy policy) noexcept {
    switch (policy) {
    case Policy::Education:
        return education_transfer(country) > 0.0 ||
               balance(country, Balance::EconomicStability) < 100.0 ||
               balance(country, Balance::LivingConditions) < 100.0;
    case Policy::Health:
        return balance(country, Balance::PublicHealth) < 100.0 ||
               balance(country, Balance::LivingConditions) < 100.0;
    case Policy::FiscalStabilization:
        return balance(country, Balance::FiscalSustainability) < 100.0;
    case Policy::Development:
        return balance(country, Balance::EconomicStability) < 100.0 ||
               balance(country, Balance::LivingConditions) < 100.0;
    }
    return false;
}

[[nodiscard]] const char *saturated_reason(Policy policy) noexcept {
    switch (policy) {
    case Policy::Education:
        return "Não há transferência de qualificação disponível e os indicadores já estão no "
               "limite.";
    case Policy::Health:
        return "Saúde pública e condições de vida já estão no limite.";
    case Policy::FiscalStabilization:
        return "A sustentabilidade fiscal já está no limite.";
    case Policy::Development:
        return "Estabilidade econômica e condições de vida já estão no limite.";
    }
    return "Política desconhecida.";
}

[[nodiscard]] const char *unavailable_reason(const Country &country, const Candidate &candidate,
                                             std::uint64_t month) noexcept {
    if (month == std::numeric_limits<std::uint64_t>::max()) {
        return "O calendário da campanha atingiu o limite de meses.";
    }
    if (candidate.cost > country.treasury) {
        return "Recursos insuficientes no tesouro para esta política.";
    }
    if (!has_useful_effect(country, *candidate.policy)) {
        return saturated_reason(*candidate.policy);
    }
    return nullptr;
}

[[nodiscard]] const char *policy_description(Policy policy) noexcept {
    switch (policy) {
    case Policy::Education:
        return "Transfere até 0,2 ponto percentual da força de trabalho básica, dividido "
               "igualmente "
               "entre qualificação técnica e superior; estabilidade econômica +0,3 e condições "
               "de vida +0,4, até 100.";
    case Policy::Health:
        return "Saúde pública +1,0 e condições de vida +0,2, até 100.";
    case Policy::FiscalStabilization:
        return "Sustentabilidade fiscal +1,2, até 100.";
    case Policy::Development:
        return "Estabilidade econômica +0,7 e condições de vida +0,5, até 100.";
    }
    return "Política desconhecida.";
}

[[nodiscard]] const char *player_reason(Policy policy) noexcept {
    switch (policy) {
    case Policy::Education:
        return "Escolha do jogador: investir na qualificação da força de trabalho.";
    case Policy::Health:
        return "Escolha do jogador: investir em saúde pública e condições de vida.";
    case Policy::FiscalStabilization:
        return "Escolha do jogador: investir na sustentabilidade fiscal.";
    case Policy::Development:
        return "Escolha do jogador: investir em estabilidade econômica e condições de vida.";
    }
    return "Política desconhecida.";
}

[[nodiscard]] std::size_t country_index(const WorldState &world, std::string_view code) {
    const auto found =
        std::find_if(world.countries.begin(), world.countries.end(),
                     [code](const Country &country) { return country.code == code; });
    if (found == world.countries.end()) {
        throw std::invalid_argument("Este território não participa da simulação da campanha.");
    }
    return static_cast<std::size_t>(found - world.countries.begin());
}

void adjust(Country &country, Balance item, double delta) noexcept {
    auto &value = country.balances[static_cast<std::size_t>(item)];
    value = std::clamp(value + delta, 0.0, 100.0);
}

void apply(Country &country, const Candidate &decision) noexcept {
    country.treasury -= decision.cost;
    if (!decision.policy) {
        return;
    }
    switch (*decision.policy) {
    case Policy::Education: {
        // A small cohort completes ongoing training; this is not instant university construction.
        auto shares = country.workforce_shares;
        const double trained = education_transfer(country);
        shares[0] -= trained;
        shares[1] += trained * 0.5;
        shares[2] += trained * 0.5;
        // Match validate_world's sum tolerance. Only repair roundoff that crosses
        // its accepted boundary; ordinary transfers retain their exact results.
        if (std::abs(shares[0] + shares[1] + shares[2] - 1.0) > 1e-9) {
            auto largest = std::max_element(shares.begin(), shares.end());
            double others = 0.0;
            for (auto share = shares.begin(); share != shares.end(); ++share) {
                if (share != largest) {
                    others += *share;
                }
            }
            *largest = 1.0 - others;
        }
        country.workforce_shares = shares;
        adjust(country, Balance::EconomicStability, 0.3);
        adjust(country, Balance::LivingConditions, 0.4);
        break;
    }
    case Policy::Health:
        adjust(country, Balance::PublicHealth, 1.0);
        adjust(country, Balance::LivingConditions, 0.2);
        break;
    case Policy::FiscalStabilization:
        adjust(country, Balance::FiscalSustainability, 1.2);
        break;
    case Policy::Development:
        adjust(country, Balance::EconomicStability, 0.7);
        adjust(country, Balance::LivingConditions, 0.5);
        break;
    }
}

[[nodiscard]] std::vector<Decision> advance_world(WorldState &world,
                                                  const PlayerChoice *player_choice = nullptr) {
    if (world.month == std::numeric_limits<std::uint64_t>::max()) {
        throw std::overflow_error("Simulation month limit reached.");
    }

    std::vector<Decision> decisions;
    std::vector<Candidate> plans;
    decisions.reserve(world.countries.size());
    plans.reserve(world.countries.size());
    // Finish potentially allocating work before committing any world mutation.
    for (std::size_t index = 0; index < world.countries.size(); ++index) {
        const auto &country = world.countries[index];
        const bool player_selected =
            player_choice != nullptr && player_choice->country_index == index;
        const auto plan = player_selected ? player_choice->candidate : choose_action(country);
        const auto name = plan.policy ? policy_name(*plan.policy) : std::string_view("wait");
        const char *reason = player_selected ? player_reason(*plan.policy) : plan.reason;
        plans.push_back(plan);
        decisions.push_back(
            {country.code, std::string(name), reason, plan.utility, plan.cost, player_selected});
    }
    for (std::size_t index = 0; index < world.countries.size(); ++index) {
        apply(world.countries[index], plans[index]);
        advance_cabinet_month(world.countries[index], world.month);
    }
    ++world.month;
    return decisions;
}

} // namespace

Simulation::Simulation(WorldState initial_state) : world_(std::move(initial_state)) {
    validate_world(world_);
}

const WorldState &Simulation::state() const noexcept { return world_; }

std::vector<Decision> Simulation::advance_month() {
    auto next = world_;
    auto decisions = advance_world(next);
    validate_world(next);
    world_ = std::move(next);
    return decisions;
}

std::vector<MinisterCandidate> Simulation::minister_candidates(
    std::string_view country_code, std::string_view ministry) const {
    return cabinet_candidates(world_.countries[country_index(world_, country_code)], ministry_index(ministry));
}

void Simulation::appoint_minister(std::string_view country_code, std::string_view ministry,
                                 std::string_view candidate, std::uint64_t expected_month,
                                 std::uint64_t expected_revision) {
    if (expected_month != world_.month)
        throw std::invalid_argument("O mês da campanha mudou. Atualize as opções do gabinete.");
    auto next = world_;
    backend::appoint_minister(next.countries[country_index(next, country_code)], ministry, candidate,
                              next.month, expected_revision);
    validate_world(next);
    world_ = std::move(next);
}

void Simulation::dismiss_minister(std::string_view country_code, std::string_view ministry,
                                 std::uint64_t expected_month, std::uint64_t expected_revision) {
    if (expected_month != world_.month)
        throw std::invalid_argument("O mês da campanha mudou. Atualize as opções do gabinete.");
    auto next = world_;
    backend::dismiss_minister(next.countries[country_index(next, country_code)], ministry, expected_revision);
    validate_world(next);
    world_ = std::move(next);
}

std::vector<PolicyOption> Simulation::policy_options(std::string_view country_code) const {
    const auto &country = world_.countries[country_index(world_, country_code)];
    std::vector<PolicyOption> options;
    options.reserve(4);
    for (const auto &candidate : policy_candidates(country)) {
        const auto *reason = unavailable_reason(country, candidate, world_.month);
        options.push_back({*candidate.policy, candidate.cost, reason == nullptr,
                           reason == nullptr ? "Pode ser aplicada neste mês." : reason,
                           policy_description(*candidate.policy)});
    }
    return options;
}

std::vector<Decision> Simulation::apply_policy(std::string_view country_code, Policy policy,
                                               std::uint64_t expected_month) {
    if (expected_month != world_.month) {
        throw std::invalid_argument(
            "O mês da campanha mudou. Atualize as opções antes de aplicar a política.");
    }
    if (policy_name(policy).empty()) {
        throw std::invalid_argument("Política desconhecida.");
    }
    const auto index = country_index(world_, country_code);
    const auto &country = world_.countries[index];
    for (const auto &candidate : policy_candidates(country)) {
        if (candidate.policy != policy) {
            continue;
        }
        if (const auto *reason = unavailable_reason(country, candidate, world_.month)) {
            throw std::invalid_argument(reason);
        }
        const PlayerChoice choice{index, candidate};
        auto next = world_;
        auto decisions = advance_world(next, &choice);
        validate_world(next);
        world_ = std::move(next);
        return decisions;
    }
    throw std::invalid_argument("Política desconhecida.");
}

} // namespace atlas::backend
