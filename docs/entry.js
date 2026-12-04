const desktopUnavailable = window.matchMedia('(max-width: 1023px), (hover: none) and (pointer: coarse)');
let openLinkedSession = new URLSearchParams(location.search).get('demo') === 'cowriting';

async function updateWorkspace() {
  if (desktopUnavailable.matches) {
    for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close();
    return;
  }

  const { startCoWriting } = await import('./main.js');
  if (openLinkedSession && !desktopUnavailable.matches) {
    openLinkedSession = false;
    startCoWriting();
  }
}

desktopUnavailable.addEventListener('change', updateWorkspace);
updateWorkspace();
