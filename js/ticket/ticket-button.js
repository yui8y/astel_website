export function createTicketButton(onClick) {
  const button = document.getElementById('ticket-button');   // HTMLのメニューにあるボタンを使う
  if (!button) return { setEnabled() {}, setLabel() {} };

  button.addEventListener('click', onClick);

  function setEnabled(on) {
    button.disabled = !on;
  }
  function setLabel(text) {
    button.textContent = text;
  }

  return { setEnabled, setLabel };
}