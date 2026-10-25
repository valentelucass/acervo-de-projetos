#include "atlas/backend/domain/simulation.hpp"

#include <exception>
#include <iomanip>
#include <iostream>

// Repro manual, deliberadamente fora do CTest enquanto o defeito estiver aberto.
// Compilar na raiz com C++20, incluindo backend/include e as duas fontes
// backend/src/domain/world.cpp e backend/src/domain/simulation.cpp. Este programa retorna 1
// quando um estado inicialmente aceito viola o contrato depois de um passo.
int main() {
    try {
        auto world = atlas::backend::make_demo_world();
        world.countries.resize(1);
        auto& country = world.countries.front();
        country.workforce_shares = {1e-10, 1.0, 0.0};
        country.treasury = 4.0;
        country.balances.fill(100.0);
        country.balances[static_cast<std::size_t>(atlas::backend::Balance::EconomicStability)] = 0.0;
        country.balances[static_cast<std::size_t>(atlas::backend::Balance::LivingConditions)] = 0.0;

        atlas::backend::validate_world(world);
        std::cout << "Estado inicial aceito.\n";
        atlas::backend::Simulation simulation(world);
        const auto decisions = simulation.advance_month();
        std::cout << "Acao: " << decisions.front().action << '\n' << std::setprecision(17);
        for (const auto share : simulation.state().countries.front().workforce_shares) {
            std::cout << "workforce_share=" << share << '\n';
        }

        try {
            atlas::backend::validate_world(simulation.state());
        } catch (const std::exception& error) {
            std::cerr << "FALHA DE INVARIANTE: advance_month produziu estado invalido: "
                      << error.what() << '\n';
            return 1;
        }
        std::cout << "Invariante preservada.\n";
        return 0;
    } catch (const std::exception& error) {
        std::cerr << "Falha ao preparar a reproducao: " << error.what() << '\n';
        return 2;
    }
}
