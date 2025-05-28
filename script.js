const cores = ["#4A90E2", "#50E3C2", "#B8E986", "#F5A623", "#D94F70", "#8B572A"]; // botão (tons suaves e vibrantes)
let indice = 0;

function mostrarMensagem() {
    const botao = document.querySelector("button");
    botao.style.backgroundColor = cores[indice];
    indice = (indice + 1) % cores.length;
}

const cores2 = ["#3B82F6", "#10B981", "#F59E0B", "#EF4444", "#8B5CF6", "#F97316"];
let indice2 = 0;

function mostrarMensagem2() {
    const proximoIndice = (indice2 + 1) % cores2.length;
    document.body.style.background = cores2[indice2];
    indice2 = proximoIndice;
}

const coresTexto = ["#4A90E2", "#50E3C2", "#B8E986", "#F5A623", "#D94F70", "#8B572A"]; // cores para o texto
let indiceTexto = 0;

function mudarCorTexto() {
    const titulo = document.querySelector("h1");
    // Pode usar índice sequencial
    titulo.style.color = coresTexto[indiceTexto];
    indiceTexto = (indiceTexto + 1) % coresTexto.length;
    
    // OU usar aleatório:
    // const corAleatoria = coresTexto[Math.floor(Math.random() * coresTexto.length)];
    // titulo.style.color = corAleatoria;
}