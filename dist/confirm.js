"use strict";
function askConfirm(
  message,
  { title = "Confirmar ação", confirmLabel = "Excluir", danger = true } = {},
) {
  return new Promise((resolve) => {
    const box = document.getElementById("confirmDlg"),
      form = box.querySelector("form"),
      confirmButton = form.querySelector('[value="confirm"]');
    box.querySelector("#confirmTitle").textContent = title;
    box.querySelector("#confirmMessage").textContent = message;
    confirmButton.textContent = confirmLabel;
    confirmButton.classList.toggle("danger", danger);
    confirmButton.classList.toggle("primary", !danger);
    const closed = () => resolve(box.returnValue === "confirm");
    form.onsubmit = (event) => {
      event.preventDefault();
      box.close(event.submitter?.value || "cancel");
    };
    box.addEventListener("close", closed, { once: true });
    box.showModal();
    requestAnimationFrame(() => form.querySelector('[value="cancel"]').focus());
  });
}
