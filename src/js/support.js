(function () {
  const button = document.getElementById('copyPixBtn');
  const key = document.getElementById('pixKey').textContent.trim();
  const status = document.getElementById('copyPixStatus');

  button.addEventListener('click', async () => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(key);
      } else {
        const field = document.createElement('textarea');
        field.value = key;
        field.style.position = 'fixed';
        field.style.opacity = '0';
        document.body.appendChild(field);
        field.select();
        const copied = document.execCommand('copy');
        field.remove();
        if (!copied) throw new Error('Falha ao copiar.');
      }
      status.textContent = 'Chave Pix copiada. Confira o destinatário no seu banco.';
    } catch (error) {
      status.textContent = 'Não foi possível copiar. Selecione a chave acima e copie manualmente.';
    }
  });
})();
