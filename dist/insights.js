let igState = { connections: [], data: [], logs: [] },
  igTab = "Resumo",
  rangeDays = "30",
  customFrom = "",
  customTo = "",
  rankBy = "reach",
  formatIG = "",
  igLoading = false;
const igLabels = {
  followers: "Seguidores",
  reach: "Alcance",
  views: "Visualizações",
  profile_views: "Visitas ao perfil",
  profile_links_taps: "Cliques na bio",
  accounts_engaged: "Contas engajadas",
  follower: "Novos seguidores",
  unfollower: "Perda de seguidores",
  like_count: "Curtidas",
  comments_count: "Comentários",
  saved: "Salvamentos",
  shares: "Compartilhamentos",
  total_interactions: "Interações totais",
  ig_reels_avg_watch_time: "Tempo médio assistido (ms)",
  rate: "Taxa de engajamento",
};
const numberIG = (v) =>
  Number.isFinite(v)
    ? v.toLocaleString("pt-BR", { maximumFractionDigits: 2 })
    : "—";
const rateIG = (m) =>
  ["like_count", "comments_count", "saved", "shares", "reach"].every((k) =>
    Number.isFinite(m[k]),
  ) && m.reach > 0
    ? ((m.like_count + m.comments_count + m.saved + m.shares) / m.reach) * 100
    : null;
const igRows = (p, k) => igState.data.filter((x) => x.p === p && x.kind === k);
function boundsIG() {
  return rangeDays === "custom"
    ? [customFrom, customTo]
    : [D(add(now, 1 - Number(rangeDays))), D()];
}
function withinIG(date) {
  let [a, b] = boundsIG();
  return date >= a && date <= b;
}
function measured(p, k) {
  return igRows(p, k).filter((x) => withinIG(x.k));
}
function mediaIG(p) {
  return igRows(p, "media").map((x) => ({ ...x.value, rate: rateIG(x.value) }));
}
function aboveIG(post) {
  let all = mediaIG(post.p).filter((m) => m.rate != null),
    cur = all.find((m) => m.id === post.igMedia);
  return (
    cur &&
    all.length >= 2 &&
    cur.rate > all.reduce((s, m) => s + m.rate, 0) / all.length
  );
}
function linkedIG(p) {
  let items = mediaIG(p.p),
    m = items.find((x) => x.id === p.igMedia);
  return (
    select(
      "igMedia",
      "Publicação do Instagram",
      '<option value="">Escolher publicação vinculada</option>' +
        items
          .map(
            (x) =>
              '<option value="' +
              esc(x.id) +
              '" ' +
              (m?.id === x.id ? "selected" : "") +
              ">" +
              esc(
                (x.caption || x.format).slice(0, 65) +
                  " · " +
                  String(x.timestamp).slice(0, 10),
              ) +
              "</option>",
          )
          .join(""),
    ) + (m ? igDetail(m) : "")
  );
}
function igDetail(m) {
  const thumb =
    m.thumbnail_url || (m.media_type !== "VIDEO" ? m.media_url : null);
  return (
    (thumb && /^https:\/\//.test(thumb)
      ? '<img class="igThumb" referrerpolicy="no-referrer" src="' +
        esc(thumb) +
        '" alt="Miniatura da publicação">'
      : "") +
    (m.format === "Reels"
      ? '<p class="meta">Reproduções · ' +
        numberIG(m.views) +
        " (visualizações)</p>"
      : "") +
    '<div class="igNumbers">' +
    Object.entries(igLabels)
      .filter(([k]) =>
        [
          "reach",
          "views",
          "like_count",
          "comments_count",
          "saved",
          "shares",
          "total_interactions",
          "rate",
          ...(m.format === "Reels" ? ["ig_reels_avg_watch_time"] : []),
        ].includes(k),
      )
      .map(
        ([k, l]) =>
          "<div><small>" +
          l +
          "</small><b>" +
          numberIG(m[k]) +
          (k === "rate" && m.rate != null ? "%" : "") +
          "</b></div>",
      )
      .join("") +
    "</div>"
  );
}
async function loadIG() {
  igState = await api("ig/data");
  render();
}
function howIG() {
  modal(
    "Como conectar",
    '<ol class="guide"><li>No Instagram, abra as configurações e mude o tipo de conta para <b>Profissional</b> (Empresa ou Criador de conteúdo).</li><li>No Meta for Developers, crie o aplicativo e adicione a Instagram API com login do Instagram. Configure as permissões <code>instagram_business_basic</code> e <code>instagram_business_manage_insights</code>.</li><li>Cadastre a URI de redirecionamento exata <code>' +
      esc(location.origin) +
      "/api/ig/callback</code>. Informe também as URLs públicas de privacidade e exclusão.</li><li>Em funções do aplicativo, adicione os perfis como testadores do Instagram. Cada perfil deve aceitar o convite nas configurações de apps e sites. Para contas externas às funções de teste, verifique o acesso avançado e a revisão do app na Meta.</li><li>No ambiente de hospedagem, cole o ID e o segredo do aplicativo Instagram nas variáveis <code>INSTAGRAM_APP_ID</code> e <code>INSTAGRAM_APP_SECRET</code>. Aplique as variáveis ao backend.</li><li>Volte a Conexões, escolha o perfil editorial e autorize a conta profissional correspondente. A primeira atualização começa ao concluir o login.</li></ol>",
  );
}
function connectionsIG() {
  return (
    '<div class="filters">' +
    btn("igGuide", "Como conectar") +
    "</div>" +
    (!igState.configured
      ? '<p class="igNote">Use Inserir token para vincular um perfil. O login automático exige as credenciais do aplicativo Meta.</p>'
      : "") +
    selProfiles()
      .map((p) => {
        let c = igState.connections.find((x) => x.p === p.id),
          status = !c
            ? "Desconectado"
            : c.expires <= Date.now()
              ? "Token expirado"
              : c.status !== "Conectado"
                ? c.status
                : c.expires - Date.now() < 864000000
                  ? "Token expirando"
                  : "Conectado";
        return group(
          esc(p.name),
          (c?.identity.profile_picture_url
            ? '<img class="avatar" referrerpolicy="no-referrer" alt="Foto do Instagram" src="' +
              esc(c.identity.profile_picture_url) +
              '">'
            : "") +
            "<p>" +
            dot(p) +
            esc(c?.identity?.username ? "@" + c.identity.username : p.user) +
            " · " +
            status +
            "</p>" +
            (c
              ? '<p class="meta">Autorização até ' +
                fmt(c.expires) +
                " · " +
                numberIG(c.identity.follows_count) +
                " seguindo · " +
                numberIG(c.identity.media_count) +
                " publicações</p><p>" +
                esc(c.identity.biography) +
                "</p>"
              : "") +
            '<div class="actions">' +
            btn(
              "igStart:" + p.id,
              c ? "Reconectar" : "Conectar Instagram",
              "btn primary",
            ) +
            btn("igToken:" + p.id, c ? "Atualizar token" : "Inserir token") +
            (c
              ? btn("igSync:" + p.id, "Atualizar agora") +
                btn("igRemove:" + p.id, "Desconectar e apagar meus dados")
              : "") +
            "</div>",
        );
      })
      .join("") +
    group(
      "Histórico de sincronização",
      igState.logs
        .filter((x) => !scope || x.p === scope)
        .map(
          (l) =>
            '<div class="item"><div><b>' +
            esc(prof(l.p).name) +
            "</b><p>" +
            esc(l.msg) +
            "</p><small>" +
            new Date(l.ts).toLocaleString("pt-BR") +
            "</small></div></div>",
        )
        .join("") || empty(),
    )
  );
}
function summaryIG(p) {
  let f = measured(p, "followers")
      .map((x) => x.value.followers)
      .filter(Number.isFinite),
    ds = measured(p, "daily"),
    reach = ds.filter((x) => Number.isFinite(x.value.reach)),
    valid = ds
      .map((x) => x.value)
      .filter((v) =>
        ["likes", "comments", "saves", "shares", "reach"].every((k) =>
          Number.isFinite(v[k]),
        ),
      ),
    sumReach = valid.reduce((a, v) => a + v.reach, 0);
  return {
    followers: f.at(-1),
    growth: f.length >= 2 ? f.at(-1) - f[0] : null,
    reach: reach.length ? reach.reduce((a, x) => a + x.value.reach, 0) : null,
    rate: sumReach
      ? (100 *
          valid.reduce(
            (a, v) => a + v.likes + v.comments + v.saves + v.shares,
            0,
          )) /
        sumReach
      : null,
  };
}
function barsIG(points) {
  if (!points.length) return '<p class="empty">Sem observações no período.</p>';
  let mx = Math.max(1, ...points.map((x) => x.n));
  return (
    '<div class="igBars">' +
    points
      .map(
        (x) =>
          "<div><span>" +
          esc(x.label) +
          '</span><i style="width:' +
          Math.max(1, (x.n / mx) * 100) +
          '%"></i><b>' +
          numberIG(x.n) +
          "</b></div>",
      )
      .join("") +
    "</div>"
  );
}
function perIG(p) {
  let vals = summaryIG(p.id),
    media = mediaIG(p.id).filter(
      (m) => withinIG(m.timestamp?.slice(0, 10)) && m.rate != null,
    ),
    bins = new Map();
  for (let m of media) {
    let d = new Date(m.timestamp),
      k =
        d.toLocaleDateString("pt-BR", {
          weekday: "long",
          timeZone: "America/Sao_Paulo",
        }) +
        " às " +
        d.toLocaleTimeString("pt-BR", {
          hour: "2-digit",
          timeZone: "America/Sao_Paulo",
        }) +
        "h";
    let arr = bins.get(k) || [];
    arr.push(m.rate);
    bins.set(k, arr);
  }
  let best = [...bins]
    .filter(([, a]) => a.length >= 2)
    .sort(
      (a, b) =>
        b[1].reduce((s, v) => s + v, 0) / b[1].length -
        a[1].reduce((s, v) => s + v, 0) / a[1].length,
    )[0];
  return group(
    esc(p.name),
    "<p>Engajamento · " +
      numberIG(vals.rate) +
      "%" +
      '</p><p class="meta">' +
      (best
        ? "Melhor horário observado · " + esc(best[0]) + " (Brasília)"
        : "Melhor horário · aguardando pelo menos duas publicações no mesmo dia da semana e hora.") +
      "</p>" +
      [
        "followers",
        "reach",
        "views",
        "profile_views",
        "profile_links_taps",
        "accounts_engaged",
        "follower",
        "unfollower",
      ]
        .map(
          (k) =>
            "<h3>" +
            igLabels[k] +
            "</h3>" +
            barsIG(
              measured(p.id, k === "followers" ? "followers" : "daily")
                .filter((x) => Number.isFinite(x.value[k]))
                .map((x) => ({ label: x.k, n: x.value[k] })),
            ),
        )
        .join(""),
  );
}
const compareIG = (p, items) =>
  group(
    "Formatos · " + esc(p.name),
    barsIG(
      formats
        .filter((f) => f !== "Stories")
        .map((f) => ({
          label: f,
          values: items.filter((x) => x.format === f && x.reach != null),
        }))
        .filter((x) => x.values.length)
        .map((x) => ({
          label: x.label + " · alcance médio",
          n: x.values.reduce((s, m) => s + m.reach, 0) / x.values.length,
        })),
    ),
  );
function metricsIG() {
  let ps = selProfiles(),
    tabs = ["Resumo", "Por perfil", "Ranking", "Público", "Manual"];
  let front =
    '<div class="filters noprint">' +
    tabs
      .map((t) => btn("igTab:" + t, t, "btn " + (igTab === t ? "primary" : "")))
      .join("") +
    "</div>";
  if (igTab === "Manual") return front + other();
  front +=
    '<div class="filters noprint"><select aria-label="Período" data-ig-filter="range">' +
    [
      ["7", "7 dias"],
      ["30", "30 dias"],
      ["90", "90 dias"],
      ["custom", "Personalizado"],
    ]
      .map(
        ([v, t]) =>
          '<option value="' +
          v +
          '" ' +
          (rangeDays === v ? "selected" : "") +
          ">" +
          t +
          "</option>",
      )
      .join("") +
    "</select>" +
    (rangeDays === "custom"
      ? '<input aria-label="Início" type="date" data-ig-filter="from" value="' +
        esc(customFrom) +
        '"><input aria-label="Fim" type="date" data-ig-filter="to" value="' +
        esc(customTo) +
        '">'
      : "") +
    btn("igCsv", "Exportar CSV") +
    btn("igPdf", "Relatório PDF") +
    "</div>";
  if (boundsIG()[0] > boundsIG()[1])
    return front + "<p>O início deve ser anterior ao fim.</p>";
  if (igTab === "Resumo")
    return (
      front +
      ps
        .map((p) => {
          let v = summaryIG(p.id);
          return group(
            esc(p.name),
            '<div class="igNumbers">' +
              [
                ["Seguidores", v.followers],
                ["Soma do alcance diário", v.reach],
                ["Engajamento (%)", v.rate],
                ["Crescimento observado", v.growth],
              ]
                .map(
                  ([l, n]) =>
                    "<div><small>" +
                    l +
                    "</small><b>" +
                    numberIG(n) +
                    "</b></div>",
                )
                .join("") +
              "</div>",
            btn("igPer:" + p.id, "Ver perfil"),
          );
        })
        .join("") +
      '<p class="meta">O alcance diário somado pode contar a mesma pessoa em dias diferentes. O crescimento usa a primeira e a última contagem observadas no intervalo.</p>'
    );
  if (igTab === "Por perfil") return front + ps.map(perIG).join("");
  if (igTab === "Público")
    return (
      front +
      ps
        .map((p) =>
          group(
            esc(p.name),
            ' <p class="meta">Última distribuição mensal disponível até o fim do período. A Meta aplica limites de audiência.</p>' +
              ["city", "country", "age", "gender"]
                .map((k, i) => {
                  let rec = igRows(p.id, "audience")
                    .filter(
                      (x) => x.k.endsWith(k) && x.value.date <= boundsIG()[1],
                    )
                    .at(-1);
                  return (
                    "<h3>" +
                    ["Cidade", "País", "Faixa etária", "Gênero"][i] +
                    "</h3>" +
                    (rec ? "<small>" + rec.value.date + "</small>" : "") +
                    barsIG(
                      (rec?.value.values || [])
                        .map((r) => ({
                          label: r.dimension_values.join(" · "),
                          n: r.value,
                        }))
                        .sort((a, b) => b.n - a.n),
                    )
                  );
                })
                .join(""),
          ),
        )
        .join("")
    );
  let posts = ps
    .flatMap((p) => mediaIG(p.id).map((m) => ({ ...m, p: p.id })))
    .filter((m) => withinIG(m.timestamp?.slice(0, 10)));
  return (
    front +
    '<div class="filters"><select data-ig-filter="rank" aria-label="Ordenar por">' +
    ["reach", "saved", "shares", "rate"]
      .map(
        (k) =>
          '<option value="' +
          k +
          '" ' +
          (rankBy === k ? "selected" : "") +
          ">" +
          igLabels[k] +
          "</option>",
      )
      .join("") +
    '</select><select data-ig-filter="format" aria-label="Formato"><option value="">Todos os formatos</option>' +
    opts(formats, formatIG) +
    "</select></div>" +
    group(
      "Ranking de publicações",
      posts
        .filter((m) => !formatIG || m.format === formatIG)
        .sort((a, b) => (b[rankBy] ?? -1) - (a[rankBy] ?? -1))
        .map((m) =>
          btn(
            "igView:" + m.p + ":" + m.id,
            esc((m.caption || m.format).slice(0, 60)) +
              " · " +
              esc(m.format) +
              " · " +
              numberIG(m[rankBy]),
            "item",
          ),
        )
        .join("") || empty(),
    ) +
    ps
      .map((p) =>
        compareIG(
          p,
          posts.filter((m) => m.p === p.id),
        ),
      )
      .join("")
  );
}
function exportIG(pdf) {
  let [from, to] = boundsIG(),
    records = [];
  for (let p of selProfiles()) {
    let row = (...a) => records.push([p.name, ...a]);
    for (const k of ["daily", "followers"])
      for (let r of measured(p.id, k))
        for (let [n, v] of Object.entries(r.value))
          row(r.k, "Perfil", igLabels[n] || n, v);
    for (let m of mediaIG(p.id).filter((m) =>
      withinIG(m.timestamp?.slice(0, 10)),
    ))
      for (let [n, l] of Object.entries(igLabels))
        if (m[n] != null)
          row(m.timestamp.slice(0, 10), m.permalink || m.id, l, m[n]);
    for (let [n, v] of Object.entries(summaryIG(p.id)))
      row(
        from + " — " + to,
        "Resumo",
        igLabels[n] || { growth: "Crescimento observado" }[n] || n,
        v ?? "—",
      );
  }
  let headers = ["Perfil", "Período", "Registro", "Indicador", "Valor"];
  if (pdf) {
    let block = document.createElement("section");
    block.id = "igPrint";
    block.innerHTML =
      "<h1>Relatório de métricas</h1><p>" +
      esc(from + " — " + to) +
      "</p><table>" +
      [headers, ...records]
        .map(
          (r) =>
            "<tr>" + r.map((v) => "<td>" + esc(v) + "</td>").join("") + "</tr>",
        )
        .join("") +
      "</table>";
    document.body.append(block);
    try {
      print();
    } finally {
      block.remove();
    }
    return;
  }
  let content = [headers, ...records]
      .map((r) =>
        r
          .map(
            (v) =>
              '"' +
              String(v)
                .replace(/^[=+@-]/, "'$&")
                .replaceAll('"', '""') +
              '"',
          )
          .join(";"),
      )
      .join("\r\n"),
    url = URL.createObjectURL(
      new Blob(["\ufeff" + content], { type: "text/csv;charset=utf-8" }),
    ),
    a = document.createElement("a");
  a.href = url;
  a.download = "pauta-metricas-" + from + "-" + to + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
async function actionIG(t, p, id) {
  if (t === "igToken") {
    modal(
      "Token do Instagram",
      "<p>Perfil editorial: <b>" +
        esc(prof(p).name) +
        '</b></p><form id="tokenForm"><label>Token de longa duração do Instagram Login<input type="password" name="token" required autocomplete="off" spellcheck="false"></label><label>Data de expiração informada pela Meta<input type="date" name="expiry" required min="' +
        D() +
        '"></label><p class="meta">Permissões necessárias: instagram_business_basic e instagram_business_manage_insights.</p><button class="btn primary">Validar token</button><p role="status" id="tokenFeedback"></p></form>',
    );
    let f = dlg.querySelector("form");
    f.onsubmit = async (e) => {
      e.preventDefault();
      let submit = f.querySelector("button"),
        note = f.querySelector("[role=status]");
      submit.disabled = true;
      try {
        let body = Object.fromEntries(new FormData(f)),
          path = "ig/token?p=" + encodeURIComponent(p),
          v = await api(path, "POST", body);
        if (
          !v.preview ||
          !(await askConfirm(
            "A conta @" +
              v.username +
              " será vinculada ao perfil " +
              prof(p).name +
              ".",
            {
              title: "Vincular conta do Instagram",
              confirmLabel: "Vincular conta",
              danger: false,
            },
          ))
        )
          return;
        let saved = await api(path, "POST", {
          ...body,
          confirm: true,
          expected: v.id,
        });
        if (!saved.ok) throw Error("Confira novamente a conta do token.");
        f.reset();
        dlg.close();
        await loadIG();
        await actionIG("igSync", p);
      } catch (err) {
        note.textContent = err.message;
        notify(err.message);
      } finally {
        submit.disabled = false;
      }
    };
    return;
  }
  if (t === "igDeleteProfile") {
    let pr = prof(p),
      connected = igState.connections.some((x) => x.p === p);
    if (
      !pr.id ||
      !(await askConfirm(
        "Posts, ideias, biblioteca, tarefas e métricas de " +
          pr.name +
          " serão apagados." +
          (connected ? " A autorização do Instagram será revogada." : "") +
          " A conta no Instagram continuará existindo.",
        { title: "Excluir perfil do Pauta", confirmLabel: "Excluir perfil" },
      ))
    )
      return;
    if (connected)
      await api("ig/remove?p=" + encodeURIComponent(p), "POST", {});
    state.profiles = state.profiles.filter((x) => x.id !== p);
    for (let key of ["posts", "ideas", "library", "tasks", "metrics"])
      state[key] = state[key].filter((x) => x.p !== p);
    if (scope === p) scope = "";
    await save();
    await loadIG();
    return;
  }
  if (t === "igGuide") return howIG();
  if (t === "igTab") {
    igTab = p;
    return render();
  }
  if (t === "igPer") {
    scope = p;
    igTab = "Por perfil";
    return render();
  }
  if (t === "igCsv" || t === "igPdf") return exportIG(t === "igPdf");
  if (t === "igView") {
    let m = mediaIG(p).find((x) => x.id === id);
    if (m)
      modal(
        m.format,
        "<p>" +
          esc(m.caption) +
          "</p><small>" +
          esc(m.timestamp) +
          "</small>" +
          igDetail(m) +
          (m.permalink?.startsWith("https://www.instagram.com/")
            ? '<a rel="noreferrer" target="_blank" href="' +
              esc(m.permalink) +
              '">Abrir publicação</a>'
            : ""),
      );
    return;
  }
  if (t === "igStart") {
    let v = await api("ig/start?p=" + encodeURIComponent(p), "POST", {});
    location.assign(v.url);
    return;
  }
  if (
    t === "igRemove" &&
    !(await askConfirm(
      "A autorização será revogada e todos os dados importados de " +
        prof(p).name +
        " serão apagados.",
      {
        title: "Desconectar Instagram",
        confirmLabel: "Desconectar e apagar",
      },
    ))
  )
    return;
  if (igLoading) return;
  igLoading = true;
  try {
    notify(
      t === "igRemove" ? "Removendo conexão…" : "Sincronizando com a Meta…",
    );
    let r = await api(
      "ig/" +
        (t === "igRemove" ? "remove" : "sync") +
        "?p=" +
        encodeURIComponent(p),
      "POST",
      {},
    );
    await loadIG();
    notify(r.message || "Dados da conexão apagados.");
  } finally {
    igLoading = false;
  }
}
document.addEventListener("change", (e) => {
  let f = e.target.dataset.igFilter;
  if (!f) return;
  let v = e.target.value;
  if (f === "range") {
    rangeDays = v;
    customFrom ||= D(add(now, -29));
    customTo ||= D();
  }
  if (f === "from") customFrom = v;
  if (f === "to") customTo = v;
  if (f === "rank") rankBy = v;
  if (f === "format") formatIG = v;
  render();
});
