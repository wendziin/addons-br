# Addons BR 🇧🇷

[![Demo](https://img.shields.io/badge/demo-ao%20vivo-22d68f)](https://addons-br.onrender.com)
[![Deploy](https://img.shields.io/badge/deploy-Render-46e3b7)](https://addons-br.onrender.com)
[![Licença](https://img.shields.io/badge/licen%C3%A7a-MIT-blue)](./LICENSE)

> Diretório dos addons **brasileiros** para Stremio, garimpados em tempo real do catálogo público do [stremio-addons.net](https://stremio-addons.net).
>
> **Demo:** <https://addons-br.onrender.com>

Projeto independente e da comunidade: **não é afiliado, endossado ou mantido pelo Stremio nem pelo stremio-addons.net**. As marcas citadas pertencem aos seus respectivos donos.

A API pública não oferece filtro por idioma. Este projeto resolve isso no próprio navegador: lê **todos** os addons publicados, normaliza os acentos e aplica um sistema de pontuação nas descrições para separar o que fala com o público brasileiro — sem backend, sem banco, sem cadastro.

## ✨ O que ele faz

- 📡 **Lê o catálogo inteiro** — percorre `/api/v0/addons?limit=100&page=N` até a última página e deduplica por UUID (hoje: ~580 addons em 6 páginas).
- 🇧🇷 **Filtra por sinais de pt-BR** — dublado, PT-BR, português, brasileiro, novelas, filmes, séries, animes, canais, desenhos, legendas, doramas…
- 🧠 **Ignora acentuação** — `SÉRIES`, `séries` e `series` caem na mesma regra.
- 🇵🇹 **Separa Portugal** — addons marcados como PT-PT/Tuga/SIC/TVI/RTP ficam de fora, a menos que tenham sinal brasileiro claro.
- 🔍 **Busca e filtros locais** — pesquise por nome/descrição/categoria e filtre por tipo de conteúdo.
- ⚡ **Instalação em um clique** — botão que abre o addon direto no Stremio via `stremio://`.
- 📱 **Responsivo e sem dependências** — HTML, CSS e JS puros. Zero build, zero npm install.

## 🚀 Rodando localmente

```bash
git clone https://github.com/wendziin/addons-br.git
cd addons-br
python3 -m http.server 8080
```

Abra <http://localhost:8080>. Também funciona abrindo o `index.html` direto no navegador, já que a API libera CORS para qualquer origem. A versão publicada fica em <https://addons-br.onrender.com>.

## ☁️ Deploy no Render

O projeto é 100% estático, então o Render hospeda de graça como **Static Site**.

**Opção A — Blueprint (recomendado):** o arquivo [`render.yaml`](./render.yaml) já descreve o serviço.

1. No [dashboard do Render](https://dashboard.render.com/), clique em **New → Blueprint**.
2. Conecte o repositório `addons-br` do GitHub.
3. Confirme e aplique. O Render cria o site com `Publish Directory = .` e te dá uma URL `https://addons-br.onrender.com`.

**Opção B — manual:** **New → Static Site** → conecte o repositório → **Build Command** vazio, **Publish Directory** `.` → **Create Static Site**.

O blueprint atual está publicado em <https://addons-br.onrender.com>. Não há variáveis de ambiente nem segredo nenhum: cada `git push` na branch `main` dispara um novo deploy automático.

## 🧪 Como o filtro funciona

1. **Lê tudo.** Busca página por página e deduplica por `uuid`.
2. **Normaliza.** Remove diacríticos com `NFD` antes do regex, então acento e caixa deixam de importar.
3. **Pontua** nome + slug + descrição. Precisa de **pelo menos uma palavra forte** e **3 pontos** no total:

| Peso | Termos |
| --- | --- |
| **+3** | `dublado/dublada/dublagem`, `PT-BR`, `português`, `brasileiro/brasileira/brasil/brazilian`, `novela(s)` |
| **+2** | `filme(s)`, `canais`, `desenho(s)`, `legendado/legendas`, `ao vivo`, `dorama(s)` |
| **+1** | `série(s)`, `anime(s)`, `temporada(s)`, `episódio(s)` |

4. **Descarta Portugal.** Se encontrar marcador lusitano (`Portugal`, `PT-PT`, `🇵🇹`, `tuga`, `em direto`, `dobragem`, `SIC`, `TVI`, `RTP`) e **nenhum** marcador brasileiro, o addon não entra.

> ⚠️ É uma heurística, não um classificador perfeito. Addons brasileiros que escrevem pouco na descrição podem escapar (ex.: `SuperStream`, que só diz "Detecção de Legendado"), e um addon internacional que cite "Brazilian Portuguese" pode entrar. Snapshot de 27/11/2026: **32 addons brasileiros entre 579 analisados**.

## 🗂 Estrutura

```
addons-br/
├── index.html    # estrutura, template dos cards e explicação do filtro
├── styles.css    # tema escuro, responsivo, skeletons e animações
├── app.js        # regras de regex, fetch paginado, busca, filtros e render
├── render.yaml   # blueprint de deploy estático no Render
└── README.md
```

## 🔌 API e atribuição

A API do stremio-addons.net é pública, somente leitura e com CORS aberto. Os [termos de uso](https://docs.stremio-addons.net/docs/legal/terms-of-use) pedem crédito visível — por isso o link aparece no cabeçalho e no rodapé do site.

Este projeto **não é afiliado** ao Stremio nem ao stremio-addons.net, e o nome do repositório não usa a marca Stremio justamente para deixar isso claro. Os addons listados pertencem aos seus autores. Nenhum dado do usuário é coletado: o filtro roda inteiramente no navegador.

## 🛠 Próximos passos

- [ ] Refinar o score com termos como "assista", "grátis", "nacional".
- [ ] Cache local do catálogo por algumas horas.
- [ ] Ordenação por estrelas/nome/novidades e filtro por categoria da API.
- [ ] Página de detalhes com instâncias e link de configuração.

## 📄 Licença

MIT — use, melhore e compartilhe.
