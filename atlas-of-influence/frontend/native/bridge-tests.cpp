#include "bridge.hpp"

#include "atlas/database/save_repository.hpp"

#include <nlohmann/json.hpp>

#include <array>
#include <chrono>
#include <exception>
#include <filesystem>
#include <iostream>
#include <limits>
#include <stdexcept>
#include <string>
#include <utility>

namespace {
using Json = nlohmann::json;

void require(bool condition, const std::string& message) {
    if (!condition) { throw std::runtime_error(message); }
}

struct TemporaryDirectory {
    std::filesystem::path parent = std::filesystem::canonical(std::filesystem::temp_directory_path());
    std::filesystem::path path = parent /
        ("atlas-bridge-test-" + std::to_string(std::chrono::steady_clock::now().time_since_epoch().count()));
    TemporaryDirectory() {
        require(std::filesystem::create_directory(path), "The isolated test directory already exists.");
    }
    ~TemporaryDirectory() {
        std::error_code ignored;
        const auto resolved = std::filesystem::weakly_canonical(path, ignored);
        if (!ignored && resolved.parent_path() == parent &&
            resolved.filename().string().starts_with("atlas-bridge-test-")) {
            std::filesystem::remove_all(resolved, ignored);
        }
    }
};

Json call(atlas::desktop::CommandBridge& bridge, const std::string& command) {
    return Json::parse(bridge.dispatch(Json::array({{{"apiVersion", 1}, {"command", command}}}).dump()));
}

Json apply_policy(atlas::desktop::CommandBridge& bridge, const std::string& country,
                  const std::string& policy, const std::string& month) {
    return Json::parse(bridge.dispatch(Json::array({{{"apiVersion", 1}, {"command", "apply_policy"},
        {"countryCode", country}, {"policy", policy}, {"expectedMonth", month}}}).dump()));
}

void test_player_policy_actions(const std::filesystem::path& directory) {
    const std::array<std::pair<const char*, double>, 4> policies{{
        {"education", 4.0}, {"health", 3.0}, {"fiscal_stabilization", 2.0}, {"development", 5.0}
    }};
    atlas::desktop::CommandBridge automatic(directory / "automatic-control.sqlite");
    const auto automatic_next = call(automatic, "advance_month");
    for (const auto& [policy, cost] : policies) {
        atlas::desktop::CommandBridge bridge(directory / (std::string(policy) + ".sqlite"));
        const auto initial = call(bridge, "get_snapshot");
        require(initial["snapshot"]["countries"][0]["policyOptions"].size() == 4,
                "The native snapshot must expose four authoritative policy options.");
        const auto applied = apply_policy(bridge, "BRA", policy, "0");
        require(applied["ok"] == true && applied["snapshot"]["month"] == "1",
                "A player policy must advance exactly one month.");
        require(applied["snapshot"]["countries"][0]["treasury"].get<double>() == 36.0 - cost,
                "The player country paid a second action or an incorrect policy cost.");
        const auto& decisions = applied["snapshot"]["decisions"];
        require(decisions.size() == 4 && decisions[0]["source"] == "player" &&
                decisions[0]["action"] == policy && decisions[0]["cost"] == cost &&
                !decisions[0]["reason"].get<std::string>().empty(),
                "The chosen policy needs an authoritative result, cost and player attribution.");
        for (std::size_t index = 1; index < 4; ++index) {
            require(decisions[index]["source"] == "ai" &&
                    applied["snapshot"]["countries"][index] == automatic_next["snapshot"]["countries"][index],
                    "Choosing one government policy changed another country's AI transition.");
        }
        const auto before_replay = call(bridge, "get_snapshot");
        require(apply_policy(bridge, "BRA", policy, "0")["ok"] == false,
                "A stale policy order was applied twice.");
        require(call(bridge, "get_snapshot") == before_replay,
                "Rejecting a stale policy mutated the world or its last decisions.");

        require(call(bridge, "save")["ok"] == true, "A player policy result could not be saved.");
        atlas::desktop::CommandBridge reopened(directory / (std::string(policy) + ".sqlite"));
        const auto restored = call(reopened, "load");
        require(restored["ok"] == true && restored["snapshot"]["month"] == "1" &&
                restored["snapshot"]["countries"] == applied["snapshot"]["countries"],
                "Policy effects or option availability changed after save/reopen.");
        require(apply_policy(reopened, "BRA", policy, "0")["ok"] == false,
                "Reopening a save enabled a stale policy replay.");
    }

    atlas::desktop::CommandBridge budget(directory / "policy-budget.sqlite");
    const auto original = call(budget, "get_snapshot");
    require(apply_policy(budget, "FRA", "education", "0")["ok"] == false,
            "A geographic country without scenario state accepted a policy.");
    require(call(budget, "get_snapshot") == original, "An unknown country changed the world.");
    require(apply_policy(budget, "CUB", "development", "0")["ok"] == true &&
            apply_policy(budget, "CUB", "development", "1")["ok"] == true,
            "The policy budget fixture failed before exhausting its resources.");
    const auto poor = call(budget, "get_snapshot");
    const auto failed = apply_policy(budget, "CUB", "development", "2");
    require(failed["ok"] == false && failed["error"].is_string(),
            "An unfunded player policy was accepted or its reason was lost.");
    require(call(budget, "get_snapshot") == poor, "An unfunded policy changed the world.");

    auto saturated_world = atlas::backend::make_demo_world();
    saturated_world.countries[0].balances.fill(100.0);
    saturated_world.countries[0].workforce_shares = {0.0, 0.0, 1.0};
    const auto saturated_path = directory / "policy-saturated.sqlite";
    atlas::database::SaveRepository saturated_repository(saturated_path);
    saturated_repository.save(saturated_world);
    atlas::desktop::CommandBridge saturated(saturated_path);
    const auto full = call(saturated, "load");
    for (const auto& [policy, cost] : policies) {
        static_cast<void>(cost);
        require(apply_policy(saturated, "BRA", policy, "0")["ok"] == false,
                "A policy without a possible effect was charged to the player.");
        require(call(saturated, "get_snapshot") == full, "A no-effect policy changed the world.");
    }
    for (const auto& option : full["snapshot"]["countries"][0]["policyOptions"]) {
        require(option["available"] == false && !option["reason"].get<std::string>().empty(),
                "An unavailable policy lacks an authoritative explanation.");
    }

    saturated_world.month = std::numeric_limits<std::uint64_t>::max();
    const auto final_path = directory / "policy-final-month.sqlite";
    atlas::database::SaveRepository final_repository(final_path);
    final_repository.save(saturated_world);
    atlas::desktop::CommandBridge final_month(final_path);
    const auto final_snapshot = call(final_month, "load");
    require(apply_policy(final_month, "USA", "health", "18446744073709551615")["ok"] == false &&
            call(final_month, "get_snapshot") == final_snapshot,
            "A player policy overflowed the month or mutated the final world.");

    atlas::desktop::CommandBridge malformed(directory / "policy-malformed.sqlite");
    const auto malformed_initial = call(malformed, "get_snapshot");
    const std::string invalid[] = {
        R"([{"apiVersion":1,"command":"apply_policy","countryCode":"BRA","policy":"health"}])",
        R"([{"apiVersion":1,"command":"apply_policy","countryCode":"BRA","policy":"war","expectedMonth":"0"}])",
        R"([{"apiVersion":1,"command":"apply_policy","countryCode":"BRA","policy":"health","expectedMonth":0}])",
        R"([{"apiVersion":1,"command":"apply_policy","countryCode":"BRA","policy":"health","expectedMonth":"00"}])",
        R"([{"apiVersion":1,"command":"apply_policy","countryCode":"BRA","policy":"health","expectedMonth":"18446744073709551616"}])",
        R"([{"apiVersion":1,"command":"apply_policy","countryCode":"BRA","policy":"health","expectedMonth":"0","cost":0}])",
        R"([{"apiVersion":1,"command":"apply_policy","countryCode":"BRA","policy":"health","expectedMonth":"0","path":"somewhere.sqlite"}])"
    };
    for (const auto& request : invalid) {
        require(Json::parse(malformed.dispatch(request))["ok"] == false,
                "A malformed policy request or caller-supplied cost was accepted.");
        require(call(malformed, "get_snapshot") == malformed_initial,
                "A malformed policy request changed the authoritative snapshot.");
    }
}
void test_cabinet_commands(const std::filesystem::path& directory) {
    const auto save_path = directory / "cabinet-command.sqlite";
    atlas::desktop::CommandBridge bridge(save_path);
    const auto invoke = [&](Json request) { return Json::parse(bridge.dispatch(Json::array({request}).dump())); };
    const auto initial = call(bridge, "get_snapshot");
    const auto& cabinet = initial["snapshot"]["countries"][0]["cabinet"];
    require(cabinet["synthetic"] == true && cabinet["mandate"] == "until_dismissed" &&
                cabinet["revision"] == "0" && cabinet["ministries"].size() == 9,
            "Cabinet snapshot is missing its mandate, synthetic label or ministry coverage.");
    for (const auto& ministry : cabinet["ministries"]) {
        require(ministry["minister"].is_null() && ministry["candidates"].size() == 3 &&
                    ministry["dismissal"]["available"] == false,
                "New campaigns must expose vacant offices and three authoritative candidates.");
        for (const auto& candidate : ministry["candidates"])
            require(candidate["fictional"] == true && candidate["monthlyEffects"]["balances"].size() == 7 &&
                        candidate["appointment"]["balanceEffects"].size() == 7,
                    "Candidates lack a fiction label or effect previews.");
    }
    require(invoke({{"apiVersion", 1}, {"command", "cabinet.candidates"}, {"countryCode", "BRA"},
                    {"ministryId", "health"}}) == initial,
            "Reading candidates mutated state or changed the response shape.");
    const Json appoint{{"apiVersion", 1}, {"command", "cabinet.appoint"}, {"countryCode", "BRA"},
        {"ministryId", "health"}, {"candidateId", "BRA-health-technical"},
        {"expectedMonth", "0"}, {"expectedCabinetRevision", "0"}};
    const auto appointed = invoke(appoint);
    require(appointed["ok"] == true && appointed["snapshot"]["month"] == "0" &&
                appointed["snapshot"]["countries"][0]["cabinet"]["revision"] == "1" &&
                appointed["snapshot"]["countries"][0]["cabinet"]["ministries"][5]["minister"]["candidateId"] == "BRA-health-technical",
            "The appointment did not reach authoritative state without advancing the month.");
    require(invoke(appoint)["ok"] == false && call(bridge, "get_snapshot") == appointed,
            "A cabinet request replay changed same-month state.");
    const auto reject = [&](Json request) {
        require(invoke(std::move(request))["ok"] == false && call(bridge, "get_snapshot") == appointed,
                "A malformed cabinet request was accepted or mutated state.");
    };
    auto invalid = appoint;
    invalid["expectedCabinetRevision"] = "1";
    invalid["candidateId"] = "USA-health-social";
    reject(invalid);
    invalid = appoint; invalid["expectedCabinetRevision"] = 1; reject(invalid);
    invalid = appoint; invalid["expectedCabinetRevision"] = "01"; reject(invalid);
    invalid = appoint; invalid["expectedCabinetRevision"] = "18446744073709551616"; reject(invalid);
    invalid = appoint; invalid["cost"] = 0; reject(invalid);
    invalid = appoint; invalid.erase("candidateId"); reject(invalid);
    invalid = appoint; invalid["countryCode"] = "FRA"; reject(invalid);
    invalid = appoint; invalid["ministryId"] = "arbitrary"; reject(invalid);
    require(call(bridge, "save")["ok"] == true, "Cabinet save failed.");
    atlas::desktop::CommandBridge reopened(save_path);
    require(call(reopened, "load")["snapshot"]["countries"] == appointed["snapshot"]["countries"],
            "Reopening lost cabinet identity, tenure, revision or effects.");
    for (int month = 0; month < 12; ++month) require(call(bridge, "advance_month")["ok"] == true, "Cabinet month failed.");
    const auto aged = call(bridge, "get_snapshot");
    const auto& minister = aged["snapshot"]["countries"][0]["cabinet"]["ministries"][5]["minister"];
    require(minister["candidateId"] == "BRA-health-technical" && minister["monthsInOffice"] == "12" &&
                minister["problems"].size() == 1 && minister["problems"][0]["severity"] == "serious",
            "Tenure expired or deterministic cabinet problems were not exposed.");
    // The 12-month AI run may have exhausted its treasury. Dismiss the independently
    // restored, still-funded cabinet to test the successful command path.
    const Json dismissal{{"apiVersion", 1}, {"command", "cabinet.dismiss"}, {"countryCode", "BRA"},
        {"ministryId", "health"}, {"expectedMonth", "0"}, {"expectedCabinetRevision", "1"}};
    const auto dismissed = Json::parse(reopened.dispatch(Json::array({dismissal}).dump()));
    require(dismissed["ok"] == true && dismissed["snapshot"]["month"] == "0" &&
                dismissed["snapshot"]["countries"][0]["cabinet"]["ministries"][5]["minister"].is_null(),
            "Dismissal did not clear the office without advancing time.");
}

void test_load_serialization_failure_is_atomic(const std::filesystem::path& directory) {
    for (const bool invalid_utf8 : {false, true}) {
        const auto save_path = directory / (invalid_utf8 ? "invalid-utf8.sqlite" : "unknown-country.sqlite");
        auto invalid = atlas::backend::make_demo_world();
        if (invalid_utf8) invalid.countries[0].name = std::string("Invalid UTF-8: ") + static_cast<char>(0xff);
        else invalid.countries[0].code = "ARG";
        atlas::database::SaveRepository repository(save_path);
        repository.save(invalid);
        atlas::desktop::CommandBridge bridge(save_path);
        // Preserve an existing played campaign and its decisions, not just month zero.
        const auto before = call(bridge, "advance_month");
        require(before["ok"] == true, "Atomic-load fixture could not create a valid live campaign.");
        const auto failed = call(bridge, "load");
        require(failed["ok"] == false && failed["error"].is_string(),
                "A save that cannot be serialized as a snapshot was accepted.");
        require(call(bridge, "get_snapshot") == before,
                "Failed snapshot construction or JSON encoding during load replaced the live campaign.");
    }
}
} // namespace

int main() {
    try {
        TemporaryDirectory temporary;
        const auto save_path = temporary.path / "saves" / "test.sqlite";
        atlas::desktop::CommandBridge bridge(save_path);
        const auto initial = call(bridge, "get_snapshot");
        require(initial["ok"] == true, "Initial snapshot failed.");
        require(initial["snapshot"]["synthetic"] == true, "Synthetic status is missing.");
        require(initial["snapshot"]["seed"].is_string() && initial["snapshot"]["month"].is_string(),
                "uint64 metadata crossed the bridge as an unsafe JS number.");
        require(initial["snapshot"]["countries"][0]["population"].is_string(),
                "Population crossed the bridge as an unsafe JS number.");
        require(!std::filesystem::exists(save_path), "Reading a snapshot unexpectedly created a save.");

        const auto missing = call(bridge, "load");
        require(missing["ok"] == false, "Missing saves must produce an error.");
        require(!std::filesystem::exists(save_path), "Loading a missing save created an empty database.");
        require(call(bridge, "get_snapshot") == initial, "A failed load reset or changed the world.");

        const auto next = call(bridge, "advance_month");
        require(next["ok"] == true && next["snapshot"]["month"] == "1", "The bridge did not advance C++ state.");
        require(next["snapshot"]["decisions"].size() == 4, "Country decisions are missing.");
        require(call(bridge, "save")["ok"] == true, "Transactional save through the bridge failed.");
        require(call(bridge, "advance_month")["snapshot"]["month"] == "2", "The second explicit step failed.");
        require(call(bridge, "load")["snapshot"]["month"] == "1", "Save/load did not restore authoritative state.");

        const auto before_invalid = call(bridge, "get_snapshot");
        const std::string invalid[] = {
            "{}", "[]", "[{}]", "not-json",
            R"([{"apiVersion":2,"command":"advance_month"}])",
            R"([{"apiVersion":1,"command":"execute_shell"}])",
            R"([{"apiVersion":1,"command":"save","path":"elsewhere.sqlite"}])",
            R"([{"apiVersion":1,"command":"advance_month"},{"apiVersion":1,"command":"advance_month"}])",
            std::string(65537, ' ')
        };
        for (const auto& payload : invalid) {
            require(Json::parse(bridge.dispatch(payload))["ok"] == false, "An invalid command was accepted.");
            require(call(bridge, "get_snapshot") == before_invalid, "Invalid input changed simulation state.");
        }

        atlas::desktop::CommandBridge smoke_bridge(temporary.path / "must-not-exist.sqlite", false);
        require(call(smoke_bridge, "save")["ok"] == false && call(smoke_bridge, "load")["ok"] == false,
                "Smoke mode allowed persistence.");
        require(!std::filesystem::exists(temporary.path / "must-not-exist.sqlite"),
                "Smoke mode touched a save database.");

        const auto edge_save = temporary.path / "uint64-edge.sqlite";
        auto edge_world = atlas::backend::make_demo_world();
        edge_world.seed = std::numeric_limits<std::uint64_t>::max();
        edge_world.month = 9'007'199'254'740'993ULL;
        edge_world.countries.front().population = std::numeric_limits<std::uint64_t>::max();
        atlas::database::SaveRepository edge_repository(edge_save);
        edge_repository.save(edge_world);
        atlas::desktop::CommandBridge edge_bridge(edge_save);
        const auto edge_response = call(edge_bridge, "load");
        require(edge_response["ok"] == true &&
                edge_response["snapshot"]["seed"] == "18446744073709551615" &&
                edge_response["snapshot"]["month"] == "9007199254740993" &&
                edge_response["snapshot"]["countries"][0]["population"] == "18446744073709551615",
                "A uint64 beyond JavaScript's safe integer range lost precision across save/bridge.");
        test_player_policy_actions(temporary.path);
        test_cabinet_commands(temporary.path);
        test_load_serialization_failure_is_atomic(temporary.path);
        std::cout << "Native bridge versioning, whitelist, uint64 strings, player policies and isolated persistence: passed.\n";
        return 0;
    } catch (const std::exception& error) {
        std::cerr << "Native bridge failure: " << error.what() << '\n';
        return 1;
    }
}
