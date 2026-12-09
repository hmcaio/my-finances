// ?closed hides the panel. On a phone the "?" moves into the shell's top bar, as in the app.
if (new URLSearchParams(location.search).has('closed')) document.body.classList.add('closed');
if (matchMedia('(max-width: 599px)').matches) {
  const button = document.querySelector('.help-btn');
  const title = document.querySelector('.title-help h1');
  document.querySelector('.topbar').append(button);
  button.style.marginLeft = 'auto';
  title.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)';
}
