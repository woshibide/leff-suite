const desktopUnavailable = window.matchMedia('(max-width: 1023px), (hover: none) and (pointer: coarse)');
let sessionRequested = new URLSearchParams(location.search).get('demo') === 'cowriting';

async function updateWorkspace() {
  if (desktopUnavailable.matches) {
    for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close();
    return;
  }

  const { startCoWriting } = await import('./main.js');
  if (sessionRequested && !desktopUnavailable.matches) {
    sessionRequested = false;
    startCoWriting();
  }
}

const shortcut = document.getElementById('cowrite');
shortcut.addEventListener('click', () => {
  sessionRequested = true;
  updateWorkspace();
});
shortcut.disabled = false;
desktopUnavailable.addEventListener('change', updateWorkspace);
updateWorkspace();
