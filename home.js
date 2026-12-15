/* CONFIGURAÇÃO PÚBLICA: preencher somente com dados reais da escola.
   Não ler dados de alunos, financeiro ou credenciais do painel nesta página.
   dias: 0 = domingo, 1 = segunda, 2 = terça ... 6 = sábado */
const PUBLIC_CONFIG = {
  whatsapp: "5511961708742", // DDI + DDD + número, apenas dígitos
  endereco: "",
  modalidades: [
    {
      nome: "Taichi",
      periodo: "Manhã",
      descricao:
        "Movimentos lentos e contínuos que trabalham equilíbrio, respiração, flexibilidade e foco. Para começar o dia com energia.",
      dias: [3, 5, 6],
      turnos: [{ inicio: "09:00", fim: "10:00" }],
    },
    {
      nome: "Kung-Fu",
      periodo: "Noite",
      descricao:
        "Arte marcial tradicional com técnica, condicionamento físico e disciplina, em turmas que fecham o seu dia com força.",
      dias: [2, 4],
      turnos: [{ inicio: "20:00", fim: "21:00" }],
    },
    {
      nome: "Boxe Chinês",
      periodo: "Noite",
      descricao:
        "Treino de golpes, defesa e condicionamento com a técnica do Kung-Fu aplicada ao combate. Intensidade e estratégia.",
      dias: [2, 4],
      turnos: [{ inicio: "21:00", fim: "22:00" }],
    },
  ],
};

const DIAS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
const DIAS_CURTO = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const TZ = "America/Sao_Paulo";
const byId = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const fmt = (t) => {
  const [h, m] = t.split(":");
  return `${parseInt(h, 10)}h${m === "00" ? "" : m}`;
};
const range = (t) => `${fmt(t.inicio)} às ${fmt(t.fim)}`;
const rangeShort = (t) => `${fmt(t.inicio)}–${fmt(t.fim)}`;
const toMin = (t) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
};
const listDays = (dias) => {
  const names = dias.map((d) => DIAS[d].toLowerCase());
  return names.length > 1
    ? names.slice(0, -1).join(", ") + " e " + names.at(-1)
    : names[0];
};

byId("year").textContent = new Date().getFullYear();

/* Agora em São Paulo (independe do fuso do visitante) */
function nowSP() {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TZ,
    weekday: "short",
    hour: "numeric",
    minute: "numeric",
    hourCycle: "h23",
  }).formatToParts(new Date());
  const get = (t) => parts.find((p) => p.type === t).value;
  const day = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(get("weekday"));
  return { day, min: Number(get("hour")) * 60 + Number(get("minute")) };
}

/* Cards de modalidade */
const ICONS = {
  "Taichi":
    '<svg viewBox="0 0 48 48" width="44" height="44" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="24" cy="24" r="19"/><path d="M24 5a9.5 9.5 0 0 1 0 19 9.5 9.5 0 0 0 0 19"/><circle cx="24" cy="14.5" r="1.8" fill="currentColor"/><circle cx="24" cy="33.5" r="1.8" fill="currentColor"/></svg>',
  "Boxe Chinês":
    '<svg viewBox="0 0 48 48" width="44" height="44" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 20v-4a6 6 0 0 1 6-6h8a6 6 0 0 1 6 6v10a10 10 0 0 1-10 10h-2a8 8 0 0 1-8-8z"/><path d="M14 30h-3v8h18v-6"/><path d="M22 20h8"/></svg>',
  "Kung-Fu":
    '<svg viewBox="0 0 48 48" width="44" height="44" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M12 6c8 10 10 22 6 36"/><path d="M22 6c8 10 10 22 6 36"/><path d="M32 6c8 10 10 22 6 36"/></svg>',
};
const cards = byId("modCards");
PUBLIC_CONFIG.modalidades.forEach((m) => {
  const card = el("article", "mod-card");
  const icon = el("div", "mod-icon");
  icon.innerHTML = ICONS[m.nome] || "";
  const head = el("div", "mod-head");
  head.append(el("h3", null, m.nome), el("span", "mod-tag", m.periodo));
  const days = el("p", "mod-days");
  days.append(el("small", null, "Dias"), document.createTextNode(listDays(m.dias)));
  const times = el("div", "mod-times");
  times.append(el("small", null, "Horários"));
  const list = el("ul");
  m.turnos.forEach((t) => list.append(el("li", null, range(t))));
  times.append(list);
  card.append(icon, head, el("p", "mod-desc", m.descricao), days, times);
  cards.append(card);
});

/* Grade semanal */
const week = byId("week");
const aulasPorDia = (d) =>
  PUBLIC_CONFIG.modalidades
    .filter((m) => m.dias.includes(d))
    .flatMap((m) => m.turnos.map((t) => ({ modalidade: m.nome, ...t })))
    .sort((a, b) => toMin(a.inicio) - toMin(b.inicio));

const today = nowSP().day;
[1, 2, 3, 4, 5, 6, 0].forEach((d) => {
  const aulas = aulasPorDia(d);
  const col = el("div", "day" + (aulas.length ? "" : " empty") + (d === today ? " today" : ""));
  const label = el("div", "day-name");
  label.append(el("span", "d-full", DIAS[d]), el("span", "d-short", DIAS_CURTO[d]));
  if (d === today) label.append(el("em", "today-tag", "Hoje"));
  col.append(label);
  if (aulas.length) {
    aulas.forEach((a) => {
      const slot = el("div", "slot " + (a.modalidade === "Taichi" ? "taichi" : a.modalidade === "Boxe Chinês" ? "boxe" : "kungfu"));
      slot.append(el("strong", null, a.modalidade), el("b", null, rangeShort(a)));
      col.append(slot);
    });
  } else {
    col.append(el("p", "no-class", "Sem aula"));
  }
  week.append(col);
});

/* Próxima aula */
(function nextClass() {
  const now = nowSP();
  for (let off = 0; off < 8; off++) {
    const d = (now.day + off) % 7;
    const next = aulasPorDia(d).find((a) => off > 0 || toMin(a.inicio) > now.min);
    if (next) {
      const quando = off === 0 ? "hoje" : off === 1 ? "amanhã" : DIAS[d].toLowerCase();
      const p = byId("nextClass");
      p.replaceChildren(
        el("span", "dot"),
        document.createTextNode("Próxima aula: "),
        el("strong", null, `${next.modalidade}, ${quando} às ${fmt(next.inicio)}`),
      );
      p.hidden = false;
      return;
    }
  }
})();

/* Endereço e WhatsApp */
if (PUBLIC_CONFIG.endereco) byId("address").textContent = PUBLIC_CONFIG.endereco;
const phone = PUBLIC_CONFIG.whatsapp.replace(/\D/g, "");
if (phone) {
  const href = `https://wa.me/${phone}?text=${encodeURIComponent("Olá! Gostaria de agendar uma aula experimental.")}`;
  document.querySelectorAll("[data-whatsapp]").forEach((a) => {
    a.href = href;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
  });
} else {
  byId("ctaWhats").hidden = true;
  document.querySelector(".fab").hidden = true;
}

/* Entrada suave das seções */
if (!matchMedia("(prefers-reduced-motion: reduce)").matches && "IntersectionObserver" in window) {
  const io = new IntersectionObserver(
    (entries) =>
      entries.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add("in");
          io.unobserve(e.target);
        }
      }),
    { threshold: 0.12 },
  );
  document
    .querySelectorAll(".mod-card, .day, .contact .container, .next")
    .forEach((n) => {
      n.classList.add("reveal");
      io.observe(n);
    });
}
