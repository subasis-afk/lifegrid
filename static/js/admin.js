document.addEventListener('submit', (event) => {
  const submitter = event.submitter;
  const message = submitter?.dataset?.confirm;
  if (message && !window.confirm(message)) {
    event.preventDefault();
  }
});
