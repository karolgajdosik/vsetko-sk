export function isActiveNav(path, href) {
  return href === '/' ? path === '/' : path === href || path.startsWith(href);
}
