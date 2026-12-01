#include "atlas/backend/domain/simulation.hpp"

#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <exception>
#include <iostream>
#include <limits>
#include <stdexcept>
#include <string>
#include <utility>
#include <vector>

namespace {
using namespace atlas::backend;

void check(bool condition, const std::string &message) {
    if (!condition) {
        throw std::runtime_error(message);
    }
}

template <typename Mutate> void rejects(Mutate mutate, const std::string &message) {
    auto world = make_demo_world();
    mutate(world);
    bool rejected = false;
    try {
        validate_world(world);
    } catch (const std::invalid_argument &) {
        rejected = true;
    }
    check(rejected, message);
}

WorldState one_country() {
    auto world = make_demo_world();
    world.countries.resize(1);
    return world;
}

constexpr std::array<Policy, 4> policies{
    {Policy::Education, Policy::Health, Policy::FiscalStabilization, Policy::Development}};
constexpr std::array<double, 4> policy_costs{{4.0, 3.0, 2.0, 5.0}};

const PolicyOption &option_for(const std::vector<PolicyOption> &options, Policy policy) {
    const auto found = std::find_if(options.begin(), options.end(), [policy](const auto &option) {
        return option.policy == policy;
    });
    check(found != options.end(), "A policy option is missing.");
    return *found;
}

template <typename Operation>
void policy_rejects_without_mutation(Simulation &simulation, Operation &&operation,
                                     const std::string &message) {
    const auto before = simulation.state();
    bool rejected = false;
    try {
        std::forward<Operation>(operation)();
    } catch (const std::exception &) {
        rejected = true;
    }
    check(rejected, message);
    check(simulation.state() == before,
          "A rejected policy operation changed the world: " + message);
}

void test_input_contract() {
    const auto world = make_demo_world();
    validate_world(world);
    check(world.countries.size() == 4, "The engineering scenario needs four country fixtures.");
    check(world.month == 0, "A new scenario starts at month zero.");
    rejects([](auto &w) { w.countries.clear(); }, "An empty world was accepted.");
    rejects([](auto &w) { w.countries[1].code = w.countries[0].code; },
            "Duplicate country identities were accepted.");
    rejects([](auto &w) { w.countries[0].name.clear(); }, "An unnamed country was accepted.");
    rejects([](auto &w) { w.countries[0].population = 0; },
            "A zero-population country was accepted.");
    rejects([](auto &w) { w.countries[0].profile = static_cast<CountryProfile>(99); },
            "An unknown country profile was accepted.");
    rejects([](auto &w) { w.countries[0].treasury = -1.0; }, "Negative resources were accepted.");
    rejects([](auto &w) { w.countries[0].treasury = std::numeric_limits<double>::infinity(); },
            "Infinite resources were accepted.");
    rejects([](auto &w) { w.countries[0].balances[0] = std::numeric_limits<double>::quiet_NaN(); },
            "A non-finite balance was accepted.");
    rejects([](auto &w) { w.countries[0].balances[0] = 100.01; },
            "An out-of-range balance was accepted.");
    rejects([](auto &w) { w.countries[0].workforce_shares = {0.8, 0.8, 0.8}; },
            "Workforce shares that do not sum to one were accepted.");
    rejects([](auto &w) { w.countries[0].workforce_shares = {-0.1, 0.5, 0.6}; },
            "A negative workforce share was accepted.");
    rejects(
        [](auto &w) {
            w.countries[0].workforce_shares[0] = std::numeric_limits<double>::quiet_NaN();
        },
        "A non-finite workforce share was accepted.");
}

void test_budget_constraint_and_explicit_time() {
    auto world = make_demo_world();
    for (auto &country : world.countries) {
        country.treasury = 0.0;
    }
    Simulation simulation(world);
    const auto before = simulation.state();
    check(simulation.state() == before, "Reading state changed the world.");
    const auto decisions = simulation.advance_month();
    check(simulation.state().month == before.month + 1,
          "One command must advance exactly one month.");
    check(decisions.size() == before.countries.size(),
          "Each country needs one auditable decision.");
    check(simulation.state().countries == before.countries,
          "An unfunded action changed country state.");
    for (const auto &decision : decisions) {
        check(decision.action == "wait", "A country spent resources it did not possess.");
        check(!decision.reason.empty(), "An AI decision has no explanation.");
        check(decision.cost == 0.0 && !decision.player_selected,
              "An AI wait carried a cost or was attributed to the player.");
    }
    static_cast<void>(simulation.advance_month());
    check(simulation.state().month == 2, "Simulation time must be the number of explicit steps.");
}

void test_needs_change_decisions() {
    auto world = one_country();
    auto &country = world.countries.front();
    country.balances.fill(100.0);
    country.workforce_shares = {0.0, 0.0, 1.0};
    country.treasury = 20.0;
    country.balances[static_cast<std::size_t>(Balance::PublicHealth)] = 0.0;
    Simulation healthcare(world);
    const auto health_decisions = healthcare.advance_month();
    check(health_decisions.front().action == "health",
          "Severe health need did not influence the policy.");
    check(healthcare.state().countries.front().balances[static_cast<std::size_t>(
              Balance::PublicHealth)] > 0.0,
          "Health investment had no relevant effect.");
    check(healthcare.state().countries.front().treasury < country.treasury,
          "Health investment did not consume its budget.");

    country.balances.fill(100.0);
    country.balances[static_cast<std::size_t>(Balance::FiscalSustainability)] = 0.0;
    Simulation fiscal(world);
    check(fiscal.advance_month().front().action == "fiscal_stabilization",
          "A fiscal emergency did not change the selected policy.");

    country.balances.fill(100.0);
    country.workforce_shares = {1.0, 0.0, 0.0};
    Simulation education(world);
    check(education.advance_month().front().action == "education",
          "A workforce qualification need did not change the selected policy.");
    check(education.state().countries.front().workforce_shares[2] > 0.0,
          "An ongoing education programme did not graduate any training cohort.");
    validate_world(education.state());
}

void test_reproduction_and_invariants() {
    Simulation first(make_demo_world());
    Simulation second(make_demo_world());
    for (int step = 0; step < 360; ++step) {
        const auto first_decisions = first.advance_month();
        const auto second_decisions = second.advance_month();
        check(first_decisions == second_decisions,
              "Repeated initial state produced different decisions.");
        check(first.state() == second.state(),
              "Repeated explicit steps produced a different world.");
        validate_world(first.state());
        for (const auto &decision : first_decisions) {
            check(!decision.country_code.empty() && !decision.action.empty() &&
                      !decision.reason.empty(),
                  "A decision cannot be audited.");
            check(std::isfinite(decision.utility), "A decision utility is non-finite.");
        }
    }
    check(first.state().seed == make_demo_world().seed, "Advancing the world discarded its seed.");
}

void test_education_preserves_accepted_workforce_boundaries() {
    const double below_one = std::nextafter(1.0, 0.0);
    const std::array<std::array<double, workforce_group_count>, 10> accepted_shares{
        {{1e-10, 1.0, 0.0},
         {1e-10, 0.0, 1.0},
         {0.0, 1.0, 0.0},
         {0.0, 0.0, 1.0},
         {1e-10, below_one, 0.0},
         {1e-10, 0.0, below_one},
         {0.47240664158016443, 0.47543769191158008, 0.052155665508255455},
         {0.52558090118691325, 0.37271129227116490, 0.10170780754192177},
         {0.001, 0.4995, 0.4995},
         {0.60, 0.25, 0.15}}};
    for (const auto &shares : accepted_shares) {
        auto world = one_country();
        auto &country = world.countries.front();
        country.workforce_shares = shares;
        country.treasury = 4.0;
        country.balances.fill(100.0);
        country.balances[static_cast<std::size_t>(Balance::EconomicStability)] = 0.0;
        country.balances[static_cast<std::size_t>(Balance::LivingConditions)] = 0.0;
        validate_world(world);

        Simulation simulation(world);
        const auto decisions = simulation.advance_month();
        check(decisions.front().action == "education",
              "The boundary fixture must exercise education.");
        validate_world(simulation.state());
        const auto &after = simulation.state().countries.front();
        check(after.workforce_shares[0] <= shares[0],
              "Education increased the basic workforce share.");
        check(after.treasury == 0.0 && simulation.state().month == 1,
              "A boundary workforce transfer changed the education cost or explicit step.");
    }
}

void test_education_keeps_ordinary_cohorts_and_saturated_destinations() {
    auto world = one_country();
    auto &country = world.countries.front();
    country.treasury = 4.0;
    country.balances.fill(100.0);
    country.balances[static_cast<std::size_t>(Balance::EconomicStability)] = 0.0;
    country.balances[static_cast<std::size_t>(Balance::LivingConditions)] = 0.0;

    country.workforce_shares = {0.60, 0.25, 0.15};
    Simulation ordinary(world);
    static_cast<void>(ordinary.advance_month());
    check(ordinary.state().countries.front().workforce_shares ==
              std::array<double, workforce_group_count>{0.60 - 0.002, 0.25 + 0.001, 0.15 + 0.001},
          "An ordinary education cohort changed its established transfer.");

    country.workforce_shares = {0.001, 0.4995, 0.4995};
    Simulation small_cohort(world);
    static_cast<void>(small_cohort.advance_month());
    check(small_cohort.state().countries.front().workforce_shares ==
              std::array<double, workforce_group_count>{0.0, 0.5, 0.5},
          "A small basic cohort was not split equally between available destinations.");

    country.workforce_shares = {1e-10, 1.0, 0.0};
    Simulation saturated(world);
    static_cast<void>(saturated.advance_month());
    check(saturated.state().countries.front().workforce_shares == country.workforce_shares,
          "A saturated destination received part of an equal-split cohort.");
}

void test_ai_baseline_and_decision_metadata() {
    const auto world = make_demo_world();
    Simulation simulation(world);
    const auto decisions = simulation.advance_month();
    const std::array<double, 4> utilities{{61.7, 63.3, 44.8, 78.98}};
    for (std::size_t index = 0; index < world.countries.size(); ++index) {
        const auto &decision = decisions[index];
        check(decision.action == "fiscal_stabilization" && decision.cost == 2.0 &&
                  !decision.player_selected,
              "Adding player policies changed the fixture's first AI choice or cost.");
        check(decision.reason == "Fund fiscal administration to improve sustainability while "
                                 "preserving the budget constraint.",
              "An AI reason changed while adding player policies.");
        check(std::abs(decision.utility - utilities[index]) < 1e-10,
              "An AI utility changed while adding player policies.");
        auto expected = world.countries[index];
        expected.treasury -= 2.0;
        expected.balances[static_cast<std::size_t>(Balance::FiscalSustainability)] += 1.2;
        check(simulation.state().countries[index] == expected,
              "The baseline AI effects changed while adding player policies.");
    }
}

void test_policy_options_names_costs_and_read_only_queries() {
    Simulation simulation(make_demo_world());
    const auto before = simulation.state();
    const auto options = simulation.policy_options("CAN");
    const std::array<std::string_view, 4> names{
        {"education", "health", "fiscal_stabilization", "development"}};
    check(options.size() == policies.size(), "Exactly four investment policies must be offered.");
    for (std::size_t index = 0; index < policies.size(); ++index) {
        const auto &option = options[index];
        check(option.policy == policies[index] && policy_name(option.policy) == names[index],
              "The policy names or their stable presentation order changed.");
        check(option.cost == policy_costs[index] && option.available,
              "An affordable useful fixture policy has the wrong cost or is unavailable.");
        check(!option.reason.empty() && !option.description.empty(),
              "An option lacks a human reason or an effect description.");
    }
    check(simulation.state() == before, "Reading policy options mutated the campaign.");
    check(policy_name(static_cast<Policy>(-1)).empty() &&
              policy_name(static_cast<Policy>(99)).empty(),
          "An unknown policy enum received a supported wire name.");
    for (const auto *code : {"", "FRA", "UNKNOWN", "can"}) {
        policy_rejects_without_mutation(
            simulation, [&] { static_cast<void>(simulation.policy_options(code)); },
            "A country outside the simulation received policy options.");
    }
}

void test_each_player_policy_replaces_one_ai_choice_and_advances_every_country() {
    const auto world = make_demo_world();
    Simulation autonomous(world);
    const auto ai_decisions = autonomous.advance_month();
    const std::array<std::array<double, balance_count>, 4> expected_balances{
        {{70.3, 62.0, 72.4, 74.0, 78.0, 68.0, 72.0},
         {70.0, 62.0, 72.2, 75.0, 78.0, 68.0, 72.0},
         {70.0, 63.2, 72.0, 74.0, 78.0, 68.0, 72.0},
         {70.7, 62.0, 72.5, 74.0, 78.0, 68.0, 72.0}}};
    constexpr std::size_t chosen_country = 2; // CAN exercises a non-first country.
    for (std::size_t policy_index = 0; policy_index < policies.size(); ++policy_index) {
        Simulation simulation(world);
        const auto decisions = simulation.apply_policy("CAN", policies[policy_index], world.month);
        check(simulation.state().month == world.month + 1 &&
                  decisions.size() == world.countries.size(),
              "A player policy must advance one complete world month.");
        check(simulation.state().seed == world.seed && simulation.state().memory == world.memory,
              "A policy discarded world metadata.");
        for (std::size_t index = 0; index < world.countries.size(); ++index) {
            if (index != chosen_country) {
                check(simulation.state().countries[index] == autonomous.state().countries[index] &&
                          decisions[index] == ai_decisions[index],
                      "A player policy changed another country's autonomous decision.");
                continue;
            }
            const auto &decision = decisions[index];
            check(decision.country_code == "CAN" &&
                      decision.action == policy_name(policies[policy_index]) &&
                      decision.player_selected && decision.cost == policy_costs[policy_index],
                  "The selected policy lacks its country, player attribution or exact cost.");
            check(decision.reason.starts_with("Escolha do jogador:") &&
                      std::isfinite(decision.utility),
                  "A player decision lacks an auditable Portuguese reason or utility.");
            const auto &country = simulation.state().countries[index];
            check(country.treasury == world.countries[index].treasury - policy_costs[policy_index],
                  "The player country was charged twice or paid a different policy cost.");
            for (std::size_t balance_index = 0; balance_index < balance_count; ++balance_index) {
                check(std::abs(country.balances[balance_index] -
                               expected_balances[policy_index][balance_index]) < 1e-10,
                      "A policy applied an incorrect effect or also executed the AI investment.");
            }
            const auto expected_shares =
                policies[policy_index] == Policy::Education
                    ? std::array<double, workforce_group_count>{0.35 - 0.002, 0.35 + 0.001,
                                                                0.30 + 0.001}
                    : world.countries[index].workforce_shares;
            check(country.workforce_shares == expected_shares,
                  "A policy changed the established workforce transfer.");
            check(country.code == world.countries[index].code &&
                      country.name == world.countries[index].name &&
                      country.profile == world.countries[index].profile &&
                      country.population == world.countries[index].population,
                  "A player policy changed identity, profile or population.");
        }
        validate_world(simulation.state());
    }
}

void test_policy_cost_boundaries_and_options_match_execution() {
    for (std::size_t index = 0; index < policies.size(); ++index) {
        for (const bool affordable : {false, true}) {
            auto world = one_country();
            world.countries.front().treasury =
                affordable ? policy_costs[index] : std::nextafter(policy_costs[index], 0.0);
            Simulation simulation(world);
            const auto options = simulation.policy_options("BRA");
            const auto &option = option_for(options, policies[index]);
            check(option.available == affordable && option.cost == policy_costs[index],
                  "An option and its exact budget boundary disagree.");
            if (affordable) {
                const auto decisions = simulation.apply_policy("BRA", policies[index], world.month);
                check(simulation.state().countries.front().treasury == 0.0 &&
                          decisions.front().cost == option.cost,
                      "A policy at the exact budget boundary did not spend its advertised cost.");
                validate_world(simulation.state());
            } else {
                check(!option.reason.empty(), "An unaffordable policy has no explanation.");
                policy_rejects_without_mutation(
                    simulation,
                    [&] {
                        static_cast<void>(
                            simulation.apply_policy("BRA", policies[index], world.month));
                    },
                    "An unaffordable policy was accepted.");
            }
        }
    }
}

void test_saturated_policy_targets_and_partial_useful_effects() {
    auto saturated = one_country();
    saturated.countries.front().balances.fill(100.0);
    saturated.countries.front().workforce_shares = {0.0, 0.0, 1.0};
    for (const auto policy : policies) {
        Simulation simulation(saturated);
        const auto options = simulation.policy_options("BRA");
        check(!option_for(options, policy).available,
              "A policy with no remaining effect was offered as available.");
        policy_rejects_without_mutation(
            simulation,
            [&] { static_cast<void>(simulation.apply_policy("BRA", policy, saturated.month)); },
            "A policy with all its targets saturated was accepted.");
    }

    struct PartialEffect {
        Policy policy;
        Balance target;
    };
    const std::array<PartialEffect, 7> cases{
        {{Policy::Education, Balance::EconomicStability},
         {Policy::Education, Balance::LivingConditions},
         {Policy::Health, Balance::PublicHealth},
         {Policy::Health, Balance::LivingConditions},
         {Policy::FiscalStabilization, Balance::FiscalSustainability},
         {Policy::Development, Balance::EconomicStability},
         {Policy::Development, Balance::LivingConditions}}};
    for (const auto &item : cases) {
        auto world = saturated;
        const auto target = static_cast<std::size_t>(item.target);
        world.countries.front().balances[target] = 99.95;
        Simulation simulation(world);
        const auto options = simulation.policy_options("BRA");
        check(option_for(options, item.policy).available,
              "A policy with one useful remaining effect was disabled.");
        static_cast<void>(simulation.apply_policy("BRA", item.policy, world.month));
        check(simulation.state().countries.front().balances[target] == 100.0,
              "A policy did not respect its existing upper balance limit.");
        validate_world(simulation.state());
    }

    auto fiscal_saturated = saturated;
    fiscal_saturated.countries.front()
        .balances[static_cast<std::size_t>(Balance::EconomicStability)] = 0.0;
    Simulation fiscal(fiscal_saturated);
    check(!option_for(fiscal.policy_options("BRA"), Policy::FiscalStabilization).available,
          "Economic need made a saturated fiscal investment useful to the player.");
    policy_rejects_without_mutation(
        fiscal,
        [&] { static_cast<void>(fiscal.apply_policy("BRA", Policy::FiscalStabilization, 0)); },
        "Positive utility bypassed the fiscal effect check.");

    auto training = saturated;
    training.countries.front().workforce_shares = {0.001, 0.4995, 0.4995};
    Simulation qualification(training);
    check(option_for(qualification.policy_options("BRA"), Policy::Education).available,
          "A useful training cohort was disabled because its other indicators were saturated.");
    static_cast<void>(qualification.apply_policy("BRA", Policy::Education, 0));
    check(qualification.state().countries.front().workforce_shares ==
              std::array<double, workforce_group_count>{0.0, 0.5, 0.5},
          "Player education did not reuse the small-cohort transfer.");

    for (const auto &shares : {std::array<double, workforce_group_count>{1e-10, 1.0, 0.0},
                               std::array<double, workforce_group_count>{1e-10, 0.0, 1.0}}) {
        auto world = saturated;
        world.countries.front().workforce_shares = shares;
        Simulation simulation(world);
        check(!option_for(simulation.policy_options("BRA"), Policy::Education).available,
              "A positive basic share bypassed a saturated equal-split destination.");
        policy_rejects_without_mutation(
            simulation,
            [&] { static_cast<void>(simulation.apply_policy("BRA", Policy::Education, 0)); },
            "Education with neither a valid transfer nor indicator margin was accepted.");
    }
}

void test_player_education_preserves_workforce_boundary_regressions() {
    const std::array<std::array<double, workforce_group_count>, 6> cases{
        {{1e-10, 1.0, 0.0},
         {1e-10, 0.0, 1.0},
         {1e-10, std::nextafter(1.0, 0.0), 0.0},
         {1e-10, 0.0, std::nextafter(1.0, 0.0)},
         {0.47240664158016443, 0.47543769191158008, 0.052155665508255455},
         {0.52558090118691325, 0.37271129227116490, 0.10170780754192177}}};
    for (const auto &shares : cases) {
        auto world = one_country();
        world.countries.front().workforce_shares = shares;
        Simulation simulation(world);
        const auto decisions = simulation.apply_policy("BRA", Policy::Education, 0);
        check(decisions.front().player_selected && decisions.front().cost == 4.0,
              "Player education lost attribution or changed its cost at a workforce boundary.");
        validate_world(simulation.state());
    }
}

void test_invalid_stale_and_final_month_policy_requests_are_atomic() {
    auto world = make_demo_world();
    world.memory.push_back({1, "BRA", "CAN", "state", "policy_fixture", 0, 5, false, ""});
    Simulation simulation(world);
    for (const auto *code : {"", "FRA", "UNKNOWN", "can"}) {
        policy_rejects_without_mutation(
            simulation,
            [&] { static_cast<void>(simulation.apply_policy(code, Policy::Health, world.month)); },
            "A country outside the simulation accepted a policy.");
    }
    for (const auto policy : {static_cast<Policy>(-1), static_cast<Policy>(99)}) {
        policy_rejects_without_mutation(
            simulation,
            [&] { static_cast<void>(simulation.apply_policy("CAN", policy, world.month)); },
            "An invalid policy enum was accepted.");
    }
    policy_rejects_without_mutation(
        simulation, [&] { static_cast<void>(simulation.apply_policy("CAN", Policy::Health, 1)); },
        "A policy with a future expected month was accepted.");

    static_cast<void>(simulation.apply_policy("CAN", Policy::Health, world.month));
    check(simulation.state().month == 1 && simulation.state().memory == world.memory,
          "A successful policy lost memory or changed the monthly step.");
    policy_rejects_without_mutation(
        simulation,
        [&] { static_cast<void>(simulation.apply_policy("CAN", Policy::Health, world.month)); },
        "A repeated policy with an obsolete expected month was accepted.");

    world.month = std::numeric_limits<std::uint64_t>::max() - 1;
    Simulation final_month(world);
    static_cast<void>(final_month.apply_policy("CAN", Policy::Health, world.month));
    check(final_month.state().month == std::numeric_limits<std::uint64_t>::max(),
          "A policy could not advance to the final representable month.");
    const auto options = final_month.policy_options("CAN");
    for (const auto policy : policies) {
        check(!option_for(options, policy).available,
              "A policy was offered after reaching the month limit.");
        policy_rejects_without_mutation(
            final_month,
            [&] {
                static_cast<void>(
                    final_month.apply_policy("CAN", policy, final_month.state().month));
            },
            "A policy advanced beyond the final month.");
    }
}

void test_player_policy_sequence_is_deterministic_and_ai_resumes() {
    Simulation first(make_demo_world());
    Simulation second(make_demo_world());
    const std::array<std::string_view, 4> countries{{"BRA", "USA", "CAN", "CUB"}};
    for (std::size_t index = 0; index < policies.size(); ++index) {
        const auto first_decisions =
            first.apply_policy(countries[index], policies[index], first.state().month);
        const auto second_decisions =
            second.apply_policy(countries[index], policies[index], second.state().month);
        check(first_decisions == second_decisions && first.state() == second.state(),
              "The same player choices did not reproduce identical decisions and world state.");
        validate_world(first.state());
    }
    const auto first_decisions = first.advance_month();
    const auto second_decisions = second.advance_month();
    check(first_decisions == second_decisions && first.state() == second.state() &&
              first.state().month == policies.size() + 1,
          "Autonomous advancement diverged after applying player policies.");
    check(std::none_of(first_decisions.begin(), first_decisions.end(),
                       [](const auto &decision) { return decision.player_selected; }),
          "A previous player override persisted into the next autonomous month.");
}

void test_memory_and_month_limit() {
    auto world = make_demo_world();
    world.memory.push_back({1, "BRA", "USA", "state", "engineering_fixture", 0, -30, true, ""});
    world.memory.push_back(
        {2, "USA", "BRA", "leader", "engineering_fixture", 0, 10, false, "demo-leader"});
    validate_world(world);
    Simulation simulation(world);
    static_cast<void>(simulation.advance_month());
    check(simulation.state().memory == world.memory,
          "Advancing time erased diplomatic responsibility.");

    rejects(
        [](auto &w) {
            w.memory.push_back({1, "BRA", "UNKNOWN", "state", "fixture", 0, 0, false, ""});
        },
        "Unknown memory participants were accepted.");
    rejects(
        [](auto &w) {
            w.memory.push_back({1, "BRA", "USA", "leader", "fixture", 0, 0, false, ""});
        },
        "A personal event without a leader identity was accepted.");
    rejects(
        [](auto &w) { w.memory.push_back({1, "BRA", "USA", "state", "fixture", 1, 0, false, ""}); },
        "A future diplomatic event was accepted.");

    world.month = std::numeric_limits<std::uint64_t>::max();
    Simulation final_month(world);
    bool overflow_rejected = false;
    try {
        static_cast<void>(final_month.advance_month());
    } catch (const std::overflow_error &) {
        overflow_rejected = true;
    }
    check(overflow_rejected, "The simulation month wrapped around.");
    check(final_month.state() == world, "A rejected advance changed the world.");
}

void test_cabinet_choices_costs_and_atomic_rejections() {
    Simulation simulation(make_demo_world());
    const auto initial = simulation.state();
    for (const auto& country : initial.countries) {
        for (std::size_t ministry = 0; ministry < ministry_count; ++ministry) {
            const auto choices = simulation.minister_candidates(country.code, ministry_id(ministry));
            check(choices.size() == 3 && ministry_index(ministry_id(ministry)) == ministry,
                  "Every ministry must offer three stable fictional profiles.");
            for (const auto& choice : choices) {
                check(!choice.name.empty() && choice.portrait_key.starts_with("minister-") &&
                          choice.appointment.available && choice.appointment.cost == 1.0,
                      "A cabinet choice lacks an identity, portrait or affordable preview.");
                check(choice.monthly_effects != choices[(choice.id == choices[0].id) ? 1 : 0].monthly_effects,
                      "Minister profiles must offer different consequences.");
            }
        }
    }
    check(simulation.state() == initial, "Reading cabinet candidates changed campaign state.");
    const auto choices = simulation.minister_candidates("BRA", "health");
    simulation.appoint_minister("BRA", "health", choices[0].id, 0, 0);
    const auto appointed = simulation.state();
    check(appointed.month == 0 && appointed.countries[0].cabinet.revision == 1 &&
              appointed.countries[0].treasury == initial.countries[0].treasury - choices[0].appointment.cost,
          "Appointing a minister must charge exactly its preview without advancing time.");
    for (std::size_t balance = 0; balance < balance_count; ++balance)
        check(appointed.countries[0].balances[balance] == initial.countries[0].balances[balance] +
                  choices[0].appointment.balance_effects[balance], "Appointment impact differs from preview.");
    check(appointed.countries[1] == initial.countries[1] && appointed.memory == initial.memory,
          "A cabinet action changed another nation or diplomatic history.");
    policy_rejects_without_mutation(simulation,
        [&] { simulation.appoint_minister("BRA", "health", choices[1].id, 0, 0); },
        "A stale same-month cabinet revision was accepted.");
    policy_rejects_without_mutation(simulation,
        [&] { simulation.appoint_minister("BRA", "health", choices[0].id, 0, 1); },
        "A minister could be reappointed to reset their tenure.");
    policy_rejects_without_mutation(simulation,
        [&] { simulation.appoint_minister("BRA", "finance", choices[1].id, 0, 1); },
        "A candidate for a different ministry was accepted.");
    policy_rejects_without_mutation(simulation,
        [&] { simulation.appoint_minister("CAN", "health", choices[1].id, 0, 0); },
        "A candidate for a different country was accepted.");
    policy_rejects_without_mutation(simulation,
        [&] { simulation.dismiss_minister("BRA", "health", 1, 1); }, "A stale month was accepted.");
    policy_rejects_without_mutation(simulation,
        [&] { simulation.dismiss_minister("BRA", "education", 0, 1); }, "A vacant ministry was dismissed.");
    policy_rejects_without_mutation(simulation,
        [&] { static_cast<void>(simulation.minister_candidates("FRA", "health")); },
        "A factual-only country received simulated ministers.");
    policy_rejects_without_mutation(simulation,
        [&] { static_cast<void>(simulation.minister_candidates("BRA", "unknown")); },
        "An unknown ministry was accepted.");
    const auto replacements = simulation.minister_candidates("BRA", "health");
    check(!replacements[0].appointment.available && replacements[1].appointment.cost == 1.75,
          "Replacement availability and costs are not reflected in the preview.");
    simulation.appoint_minister("BRA", "health", choices[1].id, 0, 1);
    const auto before_dismiss = simulation.state();
    const auto dismissal = cabinet_dismissal(before_dismiss.countries[0], ministry_index("health"));
    simulation.dismiss_minister("BRA", "health", 0, 2);
    check(simulation.state().month == 0 && simulation.state().countries[0].cabinet.revision == 3 &&
              simulation.state().countries[0].cabinet.appointments[ministry_index("health")].candidate_id.empty() &&
              simulation.state().countries[0].treasury == before_dismiss.countries[0].treasury - dismissal.cost,
          "Dismissal did not follow its cost, vacancy and no-time-advance contract.");
}

void test_cabinet_tenure_tradeoffs_and_reproduction() {
    auto world = one_country();
    world.countries[0].treasury = 100.0;
    Simulation first(world);
    first.appoint_minister("BRA", "health", "BRA-health-technical", 0, 0);
    Simulation second(first.state());
    const auto appointment = first.state().countries[0].cabinet.appointments[ministry_index("health")];
    const auto initial_revision = first.state().countries[0].cabinet.revision;
    for (std::uint64_t month = 0; month < 24; ++month) {
        const auto before = first.state();
        const auto issues = minister_problems(before.countries[0], ministry_index("health"), month);
        check(issues.size() == (month < 6 ? 0U : 1U), "Tenure problems appeared outside their announced schedule.");
        if (month >= 6)
            check(issues[0].severity == (month < 12 ? "attention" : "serious"), "Problem severity did not match its threshold.");
        check(first.advance_month() == second.advance_month() && first.state() == second.state(),
              "The same cabinet and actions did not reproduce the same world.");
        const auto& current = first.state().countries[0];
        check(current.cabinet.appointments[ministry_index("health")] == appointment &&
                  current.cabinet.revision == initial_revision,
              "A minister expired or was automatically replaced.");
        validate_world(first.state());
    }
    first.appoint_minister("BRA", "health", "BRA-health-social", first.state().month, initial_revision);
    check(minister_problems(first.state().countries[0], ministry_index("health"), first.state().month).empty(),
          "A replacement inherited the previous minister's tenure problem.");

    // A cabinet effect is independently visible in the next month, beyond the chosen policy.
    Simulation occupied(world);
    occupied.appoint_minister("BRA", "health", "BRA-health-technical", 0, 0);
    auto control_world = occupied.state();
    control_world.countries[0].cabinet = {};
    Simulation vacant(control_world);
    const auto preview = cabinet_monthly_effects(occupied.state().countries[0], 0);
    static_cast<void>(occupied.apply_policy("BRA", Policy::FiscalStabilization, 0));
    static_cast<void>(vacant.apply_policy("BRA", Policy::FiscalStabilization, 0));
    for (std::size_t i = 0; i < balance_count; ++i)
        check(std::abs(occupied.state().countries[0].balances[i] - vacant.state().countries[0].balances[i] - preview.balances[i]) < 1e-10,
              "Cabinet monthly effects differ from their authoritative preview.");
    check(std::abs(occupied.state().countries[0].treasury - vacant.state().countries[0].treasury - preview.treasury) < 1e-10,
          "Cabinet monthly spending differs from preview.");
}

void test_cabinet_budget_and_save_input_invariants() {
    for (const double treasury : {0.0, std::nextafter(1.0, 0.0), 1.0}) {
        auto world = one_country();
        world.countries[0].treasury = treasury;
        Simulation simulation(world);
        const auto options = simulation.minister_candidates("BRA", "health");
        check(options[0].appointment.available == (treasury >= 1.0), "Cabinet budget preview is inconsistent.");
        if (treasury < 1.0) {
            policy_rejects_without_mutation(simulation,
                [&] { simulation.appoint_minister("BRA", "health", options[0].id, 0, 0); },
                "An unfunded appointment was accepted.");
        } else {
            simulation.appoint_minister("BRA", "health", options[0].id, 0, 0);
            const auto before = simulation.state().countries[0];
            static_cast<void>(simulation.advance_month());
            check(simulation.state().countries[0] == before,
                  "An unfunded cabinet granted free monthly benefits or overdrew the treasury.");
            policy_rejects_without_mutation(simulation,
                [&] { simulation.dismiss_minister("BRA", "health", 1, 1); },
                "An unfunded dismissal was accepted.");
        }
    }
    rejects([](auto& world) { world.countries[0].cabinet.appointments[0] = {"BRA-economy-technical", 0}; },
            "An occupied cabinet without a revision was accepted.");
    rejects([](auto& world) {
        world.countries[0].cabinet.revision = 1;
        world.countries[0].cabinet.appointments[0] = {"BRA-economy-technical", 1};
    }, "A future appointment was accepted.");
    rejects([](auto& world) {
        world.countries[0].cabinet.revision = 1;
        world.countries[0].cabinet.appointments[0] = {"USA-economy-technical", 0};
    }, "A foreign candidate was accepted in persisted state.");
    rejects([](auto& world) { world.countries[0].cabinet.appointments[0].appointed_month = 1; },
            "A vacant ministry had an appointment date.");
    auto limited = one_country();
    limited.countries[0].cabinet.revision = std::numeric_limits<std::uint64_t>::max();
    Simulation final_revision(limited);
    check(!final_revision.minister_candidates("BRA", "health")[0].appointment.available,
          "A cabinet revision could wrap around.");
    policy_rejects_without_mutation(final_revision,
        [&] { final_revision.appoint_minister("BRA", "health", "BRA-health-technical", 0, limited.countries[0].cabinet.revision); },
        "A cabinet command overflowed its revision.");
}

} // namespace

int main() {
    try {
        test_input_contract();
        test_budget_constraint_and_explicit_time();
        test_needs_change_decisions();
        test_reproduction_and_invariants();
        test_education_preserves_accepted_workforce_boundaries();
        test_education_keeps_ordinary_cohorts_and_saturated_destinations();
        test_ai_baseline_and_decision_metadata();
        test_policy_options_names_costs_and_read_only_queries();
        test_each_player_policy_replaces_one_ai_choice_and_advances_every_country();
        test_policy_cost_boundaries_and_options_match_execution();
        test_saturated_policy_targets_and_partial_useful_effects();
        test_player_education_preserves_workforce_boundary_regressions();
        test_invalid_stale_and_final_month_policy_requests_are_atomic();
        test_player_policy_sequence_is_deterministic_and_ai_resumes();
        test_memory_and_month_limit();
        test_cabinet_choices_costs_and_atomic_rejections();
        test_cabinet_tenure_tradeoffs_and_reproduction();
        test_cabinet_budget_and_save_input_invariants();
        std::cout
            << "Backend contracts, player policies, budget, reproduction and memory: passed.\n";
        return 0;
    } catch (const std::exception &error) {
        std::cerr << "Backend test failure: " << error.what() << '\n';
        return 1;
    }
}
