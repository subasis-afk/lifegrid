(() => {
  const type = document.getElementById('accountType');
  const fields = document.getElementById('organizationFields');
  const orgName = document.getElementById('organizationName');
  if (type && fields && orgName) {
    const update = () => {
      const isOrganization = type.value === 'organization';
      fields.hidden = !isOrganization;
      orgName.required = isOrganization;
    };
    type.addEventListener('change', update);
    update();
  }
  const form = document.getElementById('registerForm');
  form?.addEventListener('submit', (event) => {
    const password = form.elements.password?.value || '';
    const confirmation = form.elements.confirm_password?.value || '';
    if (password !== confirmation) {
      event.preventDefault();
      window.alert('The password confirmation does not match.');
    }
  });
})();
