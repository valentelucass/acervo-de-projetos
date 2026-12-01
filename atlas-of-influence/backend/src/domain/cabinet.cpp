#include "atlas/backend/domain/cabinet.hpp"
#include "atlas/backend/domain/world.hpp"

#include <algorithm>
#include <limits>
#include <stdexcept>
#include <utility>

namespace atlas::backend {
namespace {
static_assert(balance_count == 7, "Cabinet effects require the seven stable national balances.");
constexpr std::array<std::string_view, ministry_count> ids{
    "economy", "finance", "infrastructure", "industry", "education", "health", "security",
    "defense", "foreign_affairs"};
constexpr std::array<std::string_view, ministry_count> names{
    "Economia", "Fazenda", "Infraestrutura", "Indústria", "Educação", "Saúde",
    "Segurança Pública", "Defesa", "Relações Exteriores"};
constexpr std::array<std::size_t, ministry_count> primary{0, 1, 2, 0, 2, 3, 4, 4, 6};
constexpr std::array<std::size_t, ministry_count> secondary{2, 0, 0, 2, 5, 2, 6, 6, 5};
constexpr std::array<std::string_view, 3> styles{"technical", "social", "fiscal"};
constexpr std::array<std::string_view, 3> style_names{
    "Gestão técnica", "Prioridade social", "Disciplina orçamentária"};

void check_ministry(std::size_t ministry) {
    if (ministry >= ministry_count) throw std::invalid_argument("Pasta ministerial desconhecida.");
}

std::size_t locale(const Country& country) {
    if (country.code == "BRA") return 0;
    if (country.code == "USA") return 1;
    if (country.code == "CAN") return 2;
    if (country.code == "CUB") return 3;
    throw std::invalid_argument("Este território não possui gabinete no cenário simulado.");
}

std::string candidate_id(const Country& country, std::size_t ministry, std::size_t style) {
    return country.code + "-" + std::string(ids[ministry]) + "-" + std::string(styles[style]);
}

std::size_t candidate_style(const Country& country, std::size_t ministry, std::string_view id) {
    for (std::size_t style = 0; style < styles.size(); ++style) {
        if (id == candidate_id(country, ministry, style)) return style;
    }
    throw std::invalid_argument("Candidato inválido para esta pasta e este país.");
}

std::string fictional_name(const Country& country, std::size_t ministry, std::size_t style) {
    // Fictional combinations only; these are not office holders or evaluations of real people.
    static constexpr std::array<std::array<std::string_view, 9>, 4> first{{
        {"Helena", "Caio", "Marina", "Rafael", "Lívia", "Daniel", "Clara", "André", "Luana"},
        {"Avery", "Morgan", "Elena", "Owen", "Maya", "Julian", "Claire", "Noah", "Zoe"},
        {"Camille", "Émile", "Nora", "Hugo", "Amelia", "Elliot", "Chloé", "Nathan", "Iris"},
        {"Lucía", "Mateo", "Adriana", "Diego", "Camila", "Gabriel", "Elisa", "Tomás", "Nadia"}}};
    static constexpr std::array<std::array<std::string_view, 3>, 4> last{{
        {"Valença", "Mendonça", "Siqueira"}, {"Whitcomb", "Alderidge", "Hartwell"},
        {"Beaulieu", "Mercier", "Fairbrook"}, {"Valdés", "Cabrera", "Montiel"}}};
    const auto index = locale(country);
    return std::string(first[index][ministry]) + " " + std::string(last[index][style]);
}

CabinetEffects base_effects(std::size_t ministry, std::size_t style) {
    CabinetEffects effects;
    effects.balances[primary[ministry]] += style == 0 ? 0.14 : style == 1 ? 0.10 : 0.07;
    effects.balances[secondary[ministry]] += 0.03;
    if (style == 0) {
        effects.balances[5] -= 0.04;
        effects.treasury = -0.08;
    } else if (style == 1) {
        effects.balances[2] += 0.08;
        effects.balances[5] += 0.04;
        effects.balances[1] -= 0.07;
        effects.treasury = -0.16;
    } else {
        effects.balances[1] += 0.10;
        effects.balances[2] -= 0.05;
        effects.treasury = 0.10;
    }
    return effects;
}

void add(CabinetEffects& target, const CabinetEffects& other) {
    for (std::size_t i = 0; i < balance_count; ++i) target.balances[i] += other.balances[i];
    target.treasury += other.treasury;
}

CabinetActionOption action_option(const Country& country, double cost, double disruption) {
    CabinetActionOption option;
    option.cost = cost;
    option.balance_effects[6] = std::max(0.0, country.balances[6] - disruption) - country.balances[6];
    option.available = country.treasury >= cost &&
                       country.cabinet.revision < std::numeric_limits<std::uint64_t>::max();
    option.reason = option.available ? "Disponível; não avança o mês da campanha."
                                    : "Recursos insuficientes no tesouro para esta mudança.";
    if (country.cabinet.revision == std::numeric_limits<std::uint64_t>::max())
        option.reason = "O limite de alterações deste gabinete foi atingido.";
    return option;
}

void validate_revision(const Country& country, std::uint64_t revision) {
    if (revision != country.cabinet.revision)
        throw std::invalid_argument("O gabinete mudou. Atualize as opções antes de decidir.");
}

void apply_action(Country& country, const CabinetActionOption& option) {
    country.treasury -= option.cost;
    for (std::size_t i = 0; i < balance_count; ++i)
        country.balances[i] = std::clamp(country.balances[i] + option.balance_effects[i], 0.0, 100.0);
    ++country.cabinet.revision;
}
} // namespace

std::string_view ministry_id(std::size_t index) { check_ministry(index); return ids[index]; }
std::string_view ministry_name(std::size_t index) { check_ministry(index); return names[index]; }

std::size_t ministry_index(std::string_view id) {
    const auto found = std::find(ids.begin(), ids.end(), id);
    if (found == ids.end()) throw std::invalid_argument("Pasta ministerial desconhecida.");
    return static_cast<std::size_t>(found - ids.begin());
}

std::vector<MinisterCandidate> cabinet_candidates(const Country& country, std::size_t ministry) {
    check_ministry(ministry);
    const auto country_locale = locale(country);
    const bool occupied = !country.cabinet.appointments[ministry].candidate_id.empty();
    std::vector<MinisterCandidate> result;
    result.reserve(styles.size());
    for (std::size_t style = 0; style < styles.size(); ++style) {
        MinisterCandidate candidate;
        candidate.id = candidate_id(country, ministry, style);
        candidate.name = fictional_name(country, ministry, style);
        const auto portrait = (ministry * 3 + style + country_locale * 5) % 16 + 1;
        candidate.portrait_key = "minister-" + std::string(portrait < 10 ? "0" : "") + std::to_string(portrait);
        candidate.style = style_names[style];
        candidate.description = "Personagem fictício. Efeitos nominais por mês; com caixa insuficiente após a política mensal, todo o efeito do gabinete é reduzido proporcionalmente. Sem prazo de mandato. Um problema simulado surge após 6 meses e dobra após 12.";
        candidate.trade_off = style == 0 ? "Especialização com menor articulação social; custa 0,08 por mês."
                           : style == 1 ? "Amplia atendimento, com pressão fiscal; custa 0,16 por mês."
                                        : "Economiza 0,10 por mês, com perda de condições de vida.";
        candidate.monthly_effects = base_effects(ministry, style);
        candidate.appointment = action_option(country, occupied ? 1.75 : 1.0, occupied ? 0.6 : 0.2);
        if (candidate.id == country.cabinet.appointments[ministry].candidate_id) {
            candidate.appointment.available = false;
            candidate.appointment.reason = "Este personagem já ocupa a pasta; seu mandato continua.";
        }
        result.push_back(std::move(candidate));
    }
    return result;
}

std::vector<MinisterProblem> minister_problems(const Country& country, std::size_t ministry,
                                             std::uint64_t month) {
    check_ministry(ministry);
    const auto& appointment = country.cabinet.appointments[ministry];
    if (appointment.candidate_id.empty()) return {};
    if (appointment.appointed_month > month) throw std::invalid_argument("Nomeação no futuro.");
    const auto tenure = month - appointment.appointed_month;
    if (tenure < 6) return {};
    const auto style = candidate_style(country, ministry, appointment.candidate_id);
    const bool serious = tenure >= 12;
    const double scale = serious ? 2.0 : 1.0;
    MinisterProblem problem;
    problem.id = std::string(styles[style]) + "-tenure";
    problem.severity = serious ? "serious" : "attention";
    problem.description = "Problema simulado: surge após 6 meses no cargo e dobra após 12; persiste até troca ou demissão. Não representa fato real.";
    if (style == 0) {
        problem.title = "Coordenação lenta · simulado";
        problem.monthly_effects.balances[6] -= 0.04 * scale;
        problem.monthly_effects.balances[primary[ministry]] -= 0.04 * scale;
    } else if (style == 1) {
        problem.title = "Pressão de custeio · simulado";
        problem.monthly_effects.balances[1] -= 0.04 * scale;
        problem.monthly_effects.treasury -= 0.08 * scale;
    } else {
        problem.title = "Demanda represada · simulado";
        problem.monthly_effects.balances[2] -= 0.06 * scale;
        problem.monthly_effects.balances[5] -= 0.04 * scale;
    }
    return {std::move(problem)};
}

CabinetActionOption cabinet_dismissal(const Country& country, std::size_t ministry) {
    check_ministry(ministry);
    static_cast<void>(locale(country));
    auto result = action_option(country, 0.75, 0.4);
    if (country.cabinet.appointments[ministry].candidate_id.empty()) {
        result.available = false;
        result.reason = "Esta pasta está vaga.";
    }
    return result;
}

CabinetEffects cabinet_monthly_effects(const Country& country, std::uint64_t month) {
    CabinetEffects effects;
    for (std::size_t ministry = 0; ministry < ministry_count; ++ministry) {
        const auto& appointment = country.cabinet.appointments[ministry];
        if (appointment.candidate_id.empty()) continue;
        add(effects, base_effects(ministry, candidate_style(country, ministry, appointment.candidate_id)));
        for (const auto& problem : minister_problems(country, ministry, month)) add(effects, problem.monthly_effects);
    }
    // Budget shortfalls scale the entire cabinet programme, including its tradeoffs.
    // A vacant cabinet has no implicit benefits, penalties or spending.
    if (effects.treasury < 0.0 && -effects.treasury > country.treasury) {
        const double scale = country.treasury / -effects.treasury;
        for (auto& value : effects.balances) value *= scale;
        effects.treasury = -country.treasury;
    }
    return effects;
}

void validate_cabinet(const Country& country, std::uint64_t month) {
    bool occupied = false;
    for (std::size_t ministry = 0; ministry < ministry_count; ++ministry) {
        const auto& appointment = country.cabinet.appointments[ministry];
        if (appointment.candidate_id.empty()) {
            if (appointment.appointed_month != 0) throw std::invalid_argument("Pasta vaga com data de nomeação.");
            continue;
        }
        occupied = true;
        static_cast<void>(locale(country));
        static_cast<void>(candidate_style(country, ministry, appointment.candidate_id));
        if (appointment.appointed_month > month) throw std::invalid_argument("Nomeação no futuro.");
    }
    if (occupied && country.cabinet.revision == 0)
        throw std::invalid_argument("Gabinete nomeado sem revisão de estado.");
}

void appoint_minister(Country& country, std::string_view ministry, std::string_view candidate,
                     std::uint64_t month, std::uint64_t expected_revision) {
    validate_revision(country, expected_revision);
    const auto index = ministry_index(ministry);
    const auto candidates = cabinet_candidates(country, index);
    const auto found = std::find_if(candidates.begin(), candidates.end(), [candidate](const auto& item) { return item.id == candidate; });
    if (found == candidates.end()) throw std::invalid_argument("Candidato inválido para esta pasta e este país.");
    if (!found->appointment.available) throw std::invalid_argument(found->appointment.reason);
    MinisterAppointment replacement{found->id, month}; // Allocate before mutating.
    country.cabinet.appointments[index] = std::move(replacement);
    apply_action(country, found->appointment);
}

void dismiss_minister(Country& country, std::string_view ministry, std::uint64_t expected_revision) {
    validate_revision(country, expected_revision);
    const auto index = ministry_index(ministry);
    const auto option = cabinet_dismissal(country, index);
    if (!option.available) throw std::invalid_argument(option.reason);
    country.cabinet.appointments[index] = {};
    apply_action(country, option);
}

void advance_cabinet_month(Country& country, std::uint64_t month) {
    const auto effects = cabinet_monthly_effects(country, month);
    for (std::size_t i = 0; i < balance_count; ++i)
        country.balances[i] = std::clamp(country.balances[i] + effects.balances[i], 0.0, 100.0);
    country.treasury = std::max(0.0, country.treasury + effects.treasury);
}
} // namespace atlas::backend
