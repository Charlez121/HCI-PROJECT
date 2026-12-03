const creatorForm = document.getElementById("creator-form");
const creatorMessage = document.getElementById("creator-message");

creatorForm.addEventListener("submit", (event) => {
  event.preventDefault();
  creatorMessage.textContent = "";

  const formData = new FormData(creatorForm);
  const submission = {
    id: Date.now().toString(),
    submittedAt: new Date().toISOString(),
    name: formData.get("name").trim(),
    email: formData.get("email").trim(),
    title: formData.get("title").trim(),
    designUrl: formData.get("designUrl").trim(),
    description: formData.get("description").trim(),
    status: "New"
  };

  try {
    saveDesignSubmissions([submission, ...getDesignSubmissions()]);
    creatorForm.reset();
    creatorMessage.textContent = "Your design idea was saved in this browser.";
  } catch (error) {
    console.error("Could not save the design idea in this browser.", error);
    creatorMessage.textContent = "We couldn't save your idea in this browser. Please try again.";
  }
});
