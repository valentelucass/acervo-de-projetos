#include "bridge.hpp"

#include "atlas/database/save_repository.hpp"

#include <nlohmann/json.hpp>

#include <charconv>
#include <cstdint>
#include <stdexcept>
#include <utility>

namespace atlas::desktop {
namespace {
using Json = nlohmann::json;
constexpr std::size_t max_request_bytes = 64 * 1024;

Json cabinet_effects(const backend::CabinetEffects& effects) {
    return {{"balances", effects.balances}, {"treasury", effects.treasury}};
}

Json cabinet_action(const backend::CabinetActionOption& option) {
    return {{"cost", option.cost}, {"balanceEffects", option.balance_effects},
            {"available", option.available}, {"reason", option.reason}};
}

Json cabinet_snapshot(const backend::Country& country, std::uint64_t month) {
    Json ministries = Json::array();
    for (std::size_t index = 0; index < backend::ministry_count; ++index) {
        Json candidates = Json::array();
        Json minister = nullptr;
        const auto& appointment = country.cabinet.appointments[index];
        for (const auto& candidate : backend::cabinet_candidates(country, index)) {
            candidates.push_back({{"id", candidate.id}, {"name", candidate.name},
                {"portraitKey", candidate.portrait_key}, {"style", candidate.style},
                {"description", candidate.description}, {"tradeOff", candidate.trade_off},
                {"fictional", true}, {"monthlyEffects", cabinet_effects(candidate.monthly_effects)},
                {"appointment", cabinet_action(candidate.appointment)}});
            if (candidate.id != appointment.candidate_id) continue;
            Json problems = Json::array();
            auto effects = candidate.monthly_effects;
            for (const auto& problem : backend::minister_problems(country, index, month)) {
                problems.push_back({{"id", problem.id}, {"title", problem.title},
                    {"description", problem.description}, {"severity", problem.severity},
                    {"monthlyEffects", cabinet_effects(problem.monthly_effects)}});
                for (std::size_t balance = 0; balance < backend::balance_count; ++balance)
                    effects.balances[balance] += problem.monthly_effects.balances[balance];
                effects.treasury += problem.monthly_effects.treasury;
            }
            minister = {{"candidateId", candidate.id}, {"name", candidate.name},
                {"portraitKey", candidate.portrait_key}, {"style", candidate.style},
                {"description", candidate.description}, {"tradeOff", candidate.trade_off},
                {"appointedMonth", std::to_string(appointment.appointed_month)},
                {"monthsInOffice", std::to_string(month - appointment.appointed_month)},
                {"monthlyEffects", cabinet_effects(effects)}, {"problems", std::move(problems)}};
        }
        ministries.push_back({{"id", backend::ministry_id(index)}, {"name", backend::ministry_name(index)},
            {"minister", std::move(minister)}, {"candidates", std::move(candidates)},
            {"dismissal", cabinet_action(backend::cabinet_dismissal(country, index))}});
    }
    return {{"synthetic", true}, {"revision", std::to_string(country.cabinet.revision)},
            {"mandate", "until_dismissed"},
            {"monthlyEffects", cabinet_effects(backend::cabinet_monthly_effects(country, month))},
            {"ministries", std::move(ministries)}};
}

Json snapshot(const backend::Simulation& simulation, const std::vector<backend::Decision>& decisions) {
    const auto& world = simulation.state();
    Json countries = Json::array();
    for (const auto& country : world.countries) {
        Json policies = Json::array();
        for (const auto& option : simulation.policy_options(country.code)) {
            policies.push_back({{"policy", backend::policy_name(option.policy)}, {"cost", option.cost},
                                {"available", option.available}, {"reason", option.reason},
                                {"description", option.description}});
        }
        countries.push_back({
            {"code", country.code}, {"name", country.name},
            {"profile", static_cast<int>(country.profile)},
            {"population", std::to_string(country.population)},
            {"balances", country.balances}, {"treasury", country.treasury},
            {"workforceShares", country.workforce_shares}, {"policyOptions", std::move(policies)},
            {"cabinet", cabinet_snapshot(country, world.month)}
        });
    }
    Json actions = Json::array();
    for (const auto& decision : decisions) {
        actions.push_back({{"countryCode", decision.country_code}, {"action", decision.action},
                           {"reason", decision.reason}, {"utility", decision.utility},
                           {"source", decision.player_selected ? "player" : "ai"}, {"cost", decision.cost}});
    }
    return {{"apiVersion", 1}, {"synthetic", true},
            {"seed", std::to_string(world.seed)}, {"month", std::to_string(world.month)},
            {"countries", std::move(countries)}, {"memoryCount", world.memory.size()},
            {"decisions", std::move(actions)}};
}

std::uint64_t request_month(const Json& value, const std::string& field = "expectedMonth") {
    if (!value.is_string()) {
        throw std::invalid_argument(field + " must be a canonical unsigned decimal string.");
    }
    const auto& text = value.get_ref<const std::string&>();
    if (text.empty() || text.size() > 20 || (text.size() > 1 && text.front() == '0')) {
        throw std::invalid_argument(field + " must be a canonical unsigned decimal string.");
    }
    std::uint64_t month{};
    const auto parsed = std::from_chars(text.data(), text.data() + text.size(), month);
    if (parsed.ec != std::errc{} || parsed.ptr != text.data() + text.size()) {
        throw std::invalid_argument(field + " exceeds the supported unsigned range.");
    }
    return month;
}

backend::Policy request_policy(const Json& value) {
    if (!value.is_string()) {
        throw std::invalid_argument("Policy must be education, health, fiscal_stabilization or development.");
    }
    const auto& policy = value.get_ref<const std::string&>();
    if (policy == "education") return backend::Policy::Education;
    if (policy == "health") return backend::Policy::Health;
    if (policy == "fiscal_stabilization") return backend::Policy::FiscalStabilization;
    if (policy == "development") return backend::Policy::Development;
    throw std::invalid_argument("Policy must be education, health, fiscal_stabilization or development.");
}

Json parse_request(std::string_view arguments) {
    if (arguments.size() > max_request_bytes) {
        throw std::invalid_argument("Command payload exceeds 64 KiB.");
    }
    auto envelope = Json::parse(arguments, [](int depth, Json::parse_event_t, Json&) {
        if (depth > 8) {
            throw std::invalid_argument("Command payload is too deeply nested.");
        }
        return true;
    });
    if (!envelope.is_array() || envelope.size() != 1 || !envelope.front().is_object()) {
        throw std::invalid_argument("atlas_command expects one request object.");
    }
    auto request = std::move(envelope.front());
    if (!request.contains("apiVersion") || !request.contains("command")) {
        throw std::invalid_argument("The request requires apiVersion and command.");
    }
    if (!request["apiVersion"].is_number_integer() || request["apiVersion"] != 1) {
        throw std::invalid_argument("Unsupported bridge API version.");
    }
    if (!request["command"].is_string() || request["command"].get_ref<const std::string&>().size() > 32) {
        throw std::invalid_argument("Command must be a supported name.");
    }
    if (request["command"] == "apply_policy") {
        if (request.size() != 5 || !request.contains("countryCode") || !request.contains("policy") ||
            !request.contains("expectedMonth")) {
            throw std::invalid_argument("apply_policy requires only countryCode, policy and expectedMonth.");
        }
        if (!request["countryCode"].is_string() ||
            request["countryCode"].get_ref<const std::string&>().empty() ||
            request["countryCode"].get_ref<const std::string&>().size() > 16) {
            throw std::invalid_argument("countryCode must identify a simulated country.");
        }
        static_cast<void>(request_policy(request["policy"]));
        static_cast<void>(request_month(request["expectedMonth"]));
    } else if (request["command"] == "cabinet.candidates" || request["command"] == "cabinet.appoint" ||
               request["command"] == "cabinet.dismiss") {
        const bool read = request["command"] == "cabinet.candidates";
        const bool appoint = request["command"] == "cabinet.appoint";
        const std::size_t fields = read ? 4U : appoint ? 7U : 6U;
        if (request.size() != fields || !request.contains("countryCode") || !request.contains("ministryId") ||
            (!read && (!request.contains("expectedMonth") || !request.contains("expectedCabinetRevision"))) ||
            (appoint && !request.contains("candidateId")))
            throw std::invalid_argument("Invalid cabinet command fields.");
        const auto valid_text = [&](const char* field, std::size_t limit) {
            return request[field].is_string() && !request[field].get_ref<const std::string&>().empty() &&
                   request[field].get_ref<const std::string&>().size() <= limit;
        };
        if (!valid_text("countryCode", 16) || !valid_text("ministryId", 32) ||
            (appoint && !valid_text("candidateId", 96)))
            throw std::invalid_argument("Invalid country, ministry or candidate identifier.");
        static_cast<void>(backend::ministry_index(request["ministryId"].get_ref<const std::string&>()));
        if (!read) {
            static_cast<void>(request_month(request["expectedMonth"]));
            static_cast<void>(request_month(request["expectedCabinetRevision"], "expectedCabinetRevision"));
        }
    } else if (request.size() != 2) {
        throw std::invalid_argument("Only apiVersion and command are accepted for this command.");
    }
    return request;
}
} // namespace

CommandBridge::CommandBridge(std::filesystem::path save_path, bool persistence_enabled)
    : save_path_(std::move(save_path)), persistence_enabled_(persistence_enabled) {
    if (save_path_.empty()) {
        throw std::invalid_argument("Native composition must supply a save path.");
    }
}

std::string CommandBridge::dispatch(std::string_view arguments) {
    try {
        const auto request = parse_request(arguments);
        const auto& command = request["command"].get_ref<const std::string&>();
        if (command == "advance_month") {
            decisions_ = simulation_.advance_month();
        } else if (command == "apply_policy") {
            decisions_ = simulation_.apply_policy(request["countryCode"].get_ref<const std::string&>(),
                                                  request_policy(request["policy"]),
                                                  request_month(request["expectedMonth"]));
        } else if (command == "cabinet.candidates") {
            static_cast<void>(simulation_.minister_candidates(
                request["countryCode"].get_ref<const std::string&>(), request["ministryId"].get_ref<const std::string&>()));
        } else if (command == "cabinet.appoint") {
            simulation_.appoint_minister(request["countryCode"].get_ref<const std::string&>(),
                request["ministryId"].get_ref<const std::string&>(), request["candidateId"].get_ref<const std::string&>(),
                request_month(request["expectedMonth"]), request_month(request["expectedCabinetRevision"], "expectedCabinetRevision"));
        } else if (command == "cabinet.dismiss") {
            simulation_.dismiss_minister(request["countryCode"].get_ref<const std::string&>(),
                request["ministryId"].get_ref<const std::string&>(), request_month(request["expectedMonth"]),
                request_month(request["expectedCabinetRevision"], "expectedCabinetRevision"));
        } else if (command == "save") {
            if (!persistence_enabled_) {
                throw std::runtime_error("Persistence is disabled during native smoke validation.");
            }
            std::filesystem::create_directories(save_path_.parent_path());
            database::SaveRepository repository(save_path_);
            repository.save(simulation_.state());
        } else if (command == "load") {
            if (!persistence_enabled_) {
                throw std::runtime_error("Persistence is disabled during native smoke validation.");
            }
            if (!std::filesystem::is_regular_file(save_path_)) {
                throw std::runtime_error("No saved campaign is available.");
            }
            database::SaveRepository repository(save_path_);
            backend::Simulation restored(repository.load());
            // A structurally valid save can still fail the presentation contract
            // (for example unsupported cabinet identities or invalid UTF-8 text).
            // Finish both snapshot construction and encoding before committing it.
            auto response = Json{{"ok", true}, {"snapshot", snapshot(restored, {})}}.dump();
            simulation_ = std::move(restored);
            decisions_.clear();
            return response;
        } else if (command != "get_snapshot") {
            throw std::invalid_argument("Unknown command; only snapshot, policy, cabinet and persistence commands are allowed.");
        }
        return Json{{"ok", true}, {"snapshot", snapshot(simulation_, decisions_)}}.dump();
    } catch (const std::exception& error) {
        return Json{{"ok", false}, {"error", error.what()}}.dump();
    }
}

} // namespace atlas::desktop
