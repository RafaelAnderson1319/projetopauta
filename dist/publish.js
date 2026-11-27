"use strict";
function installInstagramPublishButton() {
  const form = dlg.querySelector("form"),
    title = form?.elements?.title?.value,
    pid = form?.elements?.p?.value,
    date = form?.elements?.date?.value;
  if (!form || !title || form.querySelector("[data-publish-instagram]")) return;
  const post =
    state.posts.find(
      (x) => x.title === title && x.p === pid && x.date === date,
    ) || state.posts.find((x) => x.title === title && x.p === pid);
  if (!post) return;
  const actions = form.querySelector(".actions");
  if (!actions) return;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "btn primary";
  button.dataset.publishInstagram = post.id;
  button.textContent = "Publicar no Instagram";
  actions.prepend(button);
}
new MutationObserver(installInstagramPublishButton).observe(dlg, {
  childList: true,
  subtree: true,
});
document.addEventListener(
  "click",
  async (event) => {
    const button = event.target.closest("[data-publish-instagram]");
    if (!button) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const post = state.posts.find(
      (x) => x.id === button.dataset.publishInstagram,
    );
    if (!post) return;
    if (
      !(post.files || []).some((f) =>
        /\.(jpe?g|png|webp|mp4|mov)$/i.test(f.name),
      )
    )
      return notify(
        "Anexe uma imagem ou um vídeo e salve o post antes de publicar.",
      );
    if (
      !(await askConfirm(
        "O conteúdo “" +
          post.title +
          "” será enviado agora para o Instagram de " +
          prof(post.p).name +
          ".",
        {
          title: "Publicar no Instagram",
          confirmLabel: "Publicar agora",
          danger: false,
        },
      ))
    )
      return;
    button.disabled = true;
    button.textContent = "Publicando…";
    try {
      const result = await api(
        "ig/publish?p=" + encodeURIComponent(post.p),
        "POST",
        { post: post.id },
      );
      notify(result.message || "Publicado no Instagram.");
      dlg.close();
      await sync();
    } catch (error) {
      notify(error.message);
      button.disabled = false;
      button.textContent = "Publicar no Instagram";
    }
  },
  true,
);
