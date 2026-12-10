// Saved shipping addresses (per account) and the location suggestions for address forms.
// Load after store.js and autocomplete.js.

// URBN delivers within Quezon City only (the manuscript's scope), so it is the only city offered.
// City: [province / region, main postal code].
const PH_CITIES = {
  "Quezon City": ["Metro Manila", "1100"]
};
const ONLY_CITY_MESSAGE = "URBN delivers within Quezon City only. Please choose Quezon City.";

const QC_BARANGAYS = [
  "Bagong Pag-asa", "Bagumbayan", "Bahay Toro", "Batasan Hills", "Central", "Commonwealth", "Culiat",
  "Fairview", "Greater Lagro", "Holy Spirit", "Kaligayahan", "Kamuning", "Loyola Heights", "Matandang Balara",
  "Novaliches Proper", "Pasong Putik Proper", "Pasong Tamo", "Payatas", "Pinyahan", "San Bartolome",
  "Sauyo", "Socorro", "South Triangle", "Tandang Sora", "UP Campus"
];

const MAX_ADDRESSES = 5;

// ---------- Storage: the signed-in account's addresses in MySQL, most recently used first ----------
// "email" is kept in these calls for the pages that pass it; only your own addresses are loaded.
function getAddresses(email) {
  return email && email === currentEmail() ? URBN.addresses : [];
}

// The list updates on screen at once and is then saved on the server.
function writeAddresses(email, addresses) {
  if (!email || email !== currentEmail()) return;
  URBN.addresses = addresses;
  api("me/addresses", { method: "PUT", body: { addresses } })
    .catch((error) => showToast(`Address not saved: ${error.message}`, null));
}

// Pass an id to update that address. Otherwise the same place is not stored twice.
function saveAddress(email, address, id) {
  const addresses = getAddresses(email);
  const placeOf = (item) => [item.fullName, item.address, item.barangay, item.city, item.postalCode]
    .join("|").toLowerCase();
  const existingId = id || addresses.find((item) => placeOf(item) === placeOf(address))?.id;
  const entry = { ...address, id: existingId || `${Date.now()}` };
  writeAddresses(email, [entry, ...addresses.filter((item) => item.id !== entry.id)].slice(0, MAX_ADDRESSES));
  return entry;
}

function deleteAddress(email, id) {
  writeAddresses(email, getAddresses(email).filter((item) => item.id !== id));
}

// ---------- Validation ----------
// "required" and "pattern" are in the HTML; this also rejects blanks made of spaces.
function validateAddressFields(fields) {
  const inputs = Object.entries(fields).filter(([key]) => key !== "notes").map(([, input]) => input);
  inputs.forEach((input) => {
    const otherCity = input === fields.city && input.value.trim()
      && !PH_CITIES[Object.keys(PH_CITIES).find((city) => city.toLowerCase() === input.value.trim().toLowerCase())];
    input.setCustomValidity(input.value && !input.value.trim() ? "Please fill out this field."
      : otherCity ? ONLY_CITY_MESSAGE : "");
    input.oninput = () => input.setCustomValidity("");
  });
  const invalid = inputs.find((input) => !input.checkValidity());
  invalid?.reportValidity();
  return !invalid;
}

// ---------- List of saved addresses ----------
function renderAddressList(container, addresses, { selectedId, onSelect, onEdit, onDelete }) {
  container.replaceChildren(...addresses.map((address) => {
    const card = document.createElement("div");
    card.className = "address-card";
    card.classList.toggle("is-selected", address.id === selectedId);

    const text = document.createElement("p");
    const name = document.createElement("strong");
    name.textContent = `${address.fullName} · ${address.phone}`;
    text.append(name, document.createElement("br"),
      `${address.address}, Brgy. ${address.barangay}, ${address.city}, ${address.province} ${address.postalCode}`);

    const actions = document.createElement("div");
    actions.className = "address-actions";
    const addButton = (label, handler) => {
      if (!handler) return;
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = label;
      button.setAttribute("aria-label", `${label} address: ${address.address}`);
      button.addEventListener("click", () => handler(address));
      actions.append(button);
    };
    addButton(address.id === selectedId ? "Selected" : "Use", onSelect);
    addButton("Edit", onEdit);
    addButton("Delete", onDelete && (() => {
      if (confirm("Delete this saved address?")) onDelete(address);
    }));

    card.append(text, actions);
    return card;
  }));
}

// ---------- Suggestions ----------
function attachAddressSuggestions(fields, getSaved) {
  const unique = (options) => options.filter((option, index) =>
    option.value && options.findIndex((other) => other.value === option.value) === index);
  // Only saved addresses in Quezon City are suggested for the barangay and postal code.
  const inQuezonCity = (address) => String(address.city || "").trim().toLowerCase() === "quezon city";
  const fromSaved = (key, quezonCityOnly = false) => getSaved()
    .filter((address) => !quezonCityOnly || inQuezonCity(address))
    .map((address) => ({ value: address[key], note: "Used before" }));
  const cityOf = () => Object.keys(PH_CITIES)
    .find((city) => city.toLowerCase() === fields.city.value.trim().toLowerCase());

  function fillFromCity(city) {
    if (!PH_CITIES[city]) return;
    const [province, postal] = PH_CITIES[city];
    fields.province.value = province;
    fields.postalCode.value = postal;
  }

  attachSuggestions(fields.fullName, () => unique(fromSaved("fullName")));
  attachSuggestions(fields.address, () => unique(fromSaved("address")));
  attachSuggestions(fields.barangay, () => unique([
    ...fromSaved("barangay", true),
    ...QC_BARANGAYS.map((value) => ({ value, note: "Quezon City" }))
  ]), (value) => {
    if (!fields.city.value.trim() && QC_BARANGAYS.includes(value)) {
      fields.city.value = "Quezon City";
      fillFromCity("Quezon City");
    }
  });
  fields.city.placeholder = "Quezon City";
  attachSuggestions(fields.city, () =>
    Object.entries(PH_CITIES).map(([value, [note]]) => ({ value, note })), fillFromCity);
  attachSuggestions(fields.province, () => unique(Object.values(PH_CITIES).map(([value]) => ({ value }))));
  attachSuggestions(fields.postalCode, () => {
    const city = cityOf();
    return unique([
      ...fromSaved("postalCode", true),
      ...(city
        ? [{ value: PH_CITIES[city][1], note: `${city} (main code)` }]
        : Object.entries(PH_CITIES).map(([name, [, value]]) => ({ value, note: name })))
    ]);
  });
}

// The account page's address form (checkout has its own in the HTML).
function buildAddressEditor(form) {
  const definitions = [
    ["fullName", "Full name", "text"], ["phone", "Contact number", "tel"],
    ["address", "House no., street, building", "text"], ["barangay", "Barangay", "text"],
    ["city", "City / Municipality", "text"], ["province", "Province / Region", "text"],
    ["postalCode", "Postal code", "text"], ["notes", "Delivery notes (optional)", "text"]
  ];
  const fields = {};
  definitions.forEach(([key, text, type]) => {
    const box = document.createElement("div");
    const label = document.createElement("label");
    label.textContent = text;
    label.htmlFor = `edit-${key}`;
    const input = document.createElement("input");
    input.id = `edit-${key}`;
    input.type = type;
    input.required = key !== "notes";
    input.maxLength = 150;
    if (key === "phone") {
      input.pattern = "09[0-9]{9}";
      input.title = "Enter an 11-digit number starting with 09";
    }
    if (key === "postalCode") {
      input.pattern = "[0-9]{4}";
      input.title = "Enter a 4-digit postal code";
      input.inputMode = "numeric";
    }
    box.append(label, input);
    form.append(box);
    fields[key] = input;
  });

  const actions = document.createElement("div");
  actions.className = "profile-form-actions";
  actions.innerHTML = '<button type="submit" class="account-btn">Save address</button>' +
    '<button type="button" class="account-outline-btn" data-cancel>Cancel</button>';
  form.append(actions);
  return fields;
}
