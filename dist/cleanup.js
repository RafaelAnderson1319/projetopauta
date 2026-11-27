"use strict";
document.addEventListener(
  "click",
  async (event) => {
    const button = event.target.closest("[data-clean-scheduled]");
    if (!button) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const scheduled = state.posts.filter((post) => post.status === 4);
    if (!scheduled.length)
      return notify("Não há posts agendados para excluir.");
    if (
      !(await askConfirm(
        "Serão excluídos " +
          scheduled.length +
          " posts agendados de todos os perfis e as tarefas ligadas a eles. Esta ação não pode ser desfeita.",
        {
          title: "Excluir posts agendados",
          confirmLabel: "Excluir todos",
        },
      ))
    )
      return;
    const ids = new Set(scheduled.map((post) => post.id));
    state.posts = state.posts.filter((post) => !ids.has(post.id));
    state.tasks = state.tasks.filter((task) => !ids.has(task.post));
    await save();
    notify("Todos os posts agendados foram excluídos.");
  },
  true,
);
