// Open the optional project notes without changing the active scene.
const aboutDialog = document.querySelector('#about');
const aboutButton = document.querySelector('#aboutButton');

aboutButton.addEventListener('click', function () {
  aboutDialog.showModal();
});
