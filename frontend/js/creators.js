const creatorForm = document.getElementById("creator-form");
const creatorMessage = document.getElementById("creator-message");

creatorForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  creatorMessage.textContent = "";

  const formData = new FormData(creatorForm);
  const submitButton = creatorForm.querySelector('button[type="submit"]');
  if (submitButton) submitButton.disabled = true;

  try {
    await api("design-submissions", {
      method: "POST",
      body: {
        name: formData.get("name").trim(),
        email: formData.get("email").trim(),
        title: formData.get("title").trim(),
        designUrl: formData.get("designUrl").trim(),
        description: formData.get("description").trim()
      }
    });
    creatorForm.reset();
    creatorMessage.textContent = "Thanks! Your design idea was sent to the URBN team. We review every design and will email you if yours is selected.";
  } catch (error) {
    creatorMessage.textContent = error.message;
  } finally {
    if (submitButton) submitButton.disabled = false;
  }
});
