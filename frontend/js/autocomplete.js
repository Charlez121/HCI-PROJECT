// A small dropdown of suggestions under a text field. Typing anything else is still allowed.
// getOptions() returns [{ value, note }]; onPick(value) runs after a choice.
function attachSuggestions(input, getOptions, onPick) {
  const wrap = document.createElement("div");
  wrap.className = "combo";
  input.before(wrap);
  wrap.append(input);

  const list = document.createElement("ul");
  list.className = "combo-list";
  list.id = `${input.id}-options`;
  list.setAttribute("role", "listbox");
  list.hidden = true;
  wrap.append(list);

  input.setAttribute("autocomplete", "off");
  input.setAttribute("role", "combobox");
  input.setAttribute("aria-autocomplete", "list");
  input.setAttribute("aria-controls", list.id);
  input.setAttribute("aria-expanded", "false");

  let options = [];
  let activeIndex = -1;

  function close() {
    list.hidden = true;
    activeIndex = -1;
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
  }

  function pick(value) {
    input.value = value;
    input.setCustomValidity("");
    close();
    onPick?.(value);
  }

  function open() {
    const typed = input.value.trim().toLowerCase();
    const all = getOptions();
    // A field that already holds a full suggestion shows the whole list again.
    const exact = all.some((option) => option.value.toLowerCase() === typed);
    options = all.filter((option) => exact || option.value.toLowerCase().includes(typed)).slice(0, 8);
    activeIndex = -1;
    input.removeAttribute("aria-activedescendant");

    list.replaceChildren(...options.map((option, index) => {
      const item = document.createElement("li");
      item.id = `${list.id}-${index}`;
      item.setAttribute("role", "option");
      item.textContent = option.value;
      if (option.note) {
        const note = document.createElement("small");
        note.textContent = option.note;
        item.append(note);
      }
      // Without this the input would lose focus before the click lands.
      item.addEventListener("mousedown", (event) => event.preventDefault());
      item.addEventListener("click", () => pick(option.value));
      return item;
    }));
    list.hidden = options.length === 0;
    input.setAttribute("aria-expanded", String(options.length > 0));
  }

  input.addEventListener("focus", open);
  input.addEventListener("click", open);
  input.addEventListener("input", open);
  input.addEventListener("blur", close);
  input.addEventListener("keydown", (event) => {
    if (event.key === "Escape") close();
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (list.hidden) open();
      if (!options.length) return;
      const step = event.key === "ArrowDown" ? 1 : -1;
      activeIndex = activeIndex === -1 && step === -1
        ? options.length - 1
        : (activeIndex + step + options.length) % options.length;
      Array.from(list.children).forEach((item, index) => item.setAttribute("aria-selected", String(index === activeIndex)));
      input.setAttribute("aria-activedescendant", list.children[activeIndex].id);
      list.children[activeIndex].scrollIntoView({ block: "nearest" });
    }
    if (event.key === "Enter" && !list.hidden && activeIndex >= 0) {
      event.preventDefault();
      pick(options[activeIndex].value);
    }
  });
}
