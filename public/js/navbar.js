
document.addEventListener("DOMContentLoaded", () => {
    const navbarToggle = document.getElementById("navbarToggle");
    const navLinks = document.getElementById("navLinks");

    if (navbarToggle && navLinks) {

        // Toggle mobile navigation
        navbarToggle.addEventListener("click", () => {
            navLinks.classList.toggle("active");

            const isExpanded = navLinks.classList.contains("active");
            navbarToggle.setAttribute("aria-expanded", isExpanded);
        });

        // Close menu after clicking a navigation link
        navLinks.querySelectorAll("a").forEach(link => {
            link.addEventListener("click", () => {
                navLinks.classList.remove("active");
                navbarToggle.setAttribute("aria-expanded", "false");
            });
        });

        // Close menu when Escape key is pressed
        document.addEventListener("keydown", (event) => {
            if (event.key === "Escape") {
                navLinks.classList.remove("active");
                navbarToggle.setAttribute("aria-expanded", "false");
            }
        });
    }
});
