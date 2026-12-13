// Keep the catalog stable while editing. Only the ordered selection is persisted.
window.PortalModulePicker = function (form, names, saved, onChange) {
  const picker = form.querySelector('[data-picker]');
  const first = form.querySelector('select');
  const submit = form.querySelector('button');
  const output = form.querySelector('output');
  const order = saved.slice();
  const fields = Object.entries(names).map(([key, name]) => {
    const label = document.createElement('label');
    const input = document.createElement('input');
    const number = document.createElement('small');
    input.type = 'checkbox';
    input.name = 'module';
    input.value = key;
    input.checked = order.includes(key);
    number.setAttribute('aria-hidden', 'true');
    label.append(input, name, number);
    picker.append(label);
    return {key, input, number};
  });

  function render() {
    const size = order.length;
    for (const {key, input, number} of fields) {
      input.disabled = !input.checked && size >= 8;
      number.textContent = input.checked ? String(order.indexOf(key) + 1) : '';
    }
    first.replaceChildren(...order.map(key => new Option(names[key], key)));
    if (!size) first.add(new Option('请先勾选功能', ''));
    first.disabled = size < 2;
    submit.disabled = size < 2 || size > 8;
    output.textContent = size < 2 ? '还需选择 ' + (2 - size) + ' 张' :
      '已选 ' + size + ' 张' + (size === 8 ? '，请先取消一张再更换' : '');
  }

  form.onchange = ({target}) => {
    const key = target.value;
    const index = order.indexOf(key);
    if (index >= 0) order.splice(index, 1);
    if (target === first) order.unshift(key);
    else if (target.checked) order.push(key);
    render();
    onChange?.();
  };
  render();
  return () => order.slice();
};
