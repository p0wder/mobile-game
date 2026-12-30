// Looks. Each opens after a number of lines cleared across all games. Block colours are indexed by SHAPES colour, 1 to 7.
export const THEMES = [
  { id: 'toybox', name: 'Toybox', lines: 0, ground: '#f6b52e', ray: '#fbc650', ink: '#3b1c0a', tray: '#7a2e1d', side: '#54190e', cell: '#5e2015', arrow: '#ffd98a', btn: '#d93a2b', btnd: '#9d2217',
    blocks: ['', '#ff8a3c', '#38b6e8', '#ffd23f', '#f2f0e4', '#f0554a', '#5cc46a', '#f58fb8'] },
  { id: 'reef', name: 'Reef', lines: 40, ground: '#17a7a5', ray: '#2bb8b3', ink: '#04302f', tray: '#075a63', side: '#043c44', cell: '#064a53', arrow: '#b9f3e4', btn: '#ff6f52', btnd: '#bf4029',
    blocks: ['', '#ffd23f', '#ff6b57', '#fff1d6', '#3ecf8e', '#ff9fd0', '#4aa3ff', '#8a6bff'] },
  { id: 'picnic', name: 'Picnic', lines: 120, ground: '#ee6352', ray: '#f47766', ink: '#3d0a08', tray: '#fff3e2', side: '#d9b793', cell: '#f3dfc6', arrow: '#c33d2e', btn: '#2f7d4f', btnd: '#1c5534',
    blocks: ['', '#f29f05', '#1f6b43', '#e0453a', '#4a86dd', '#6b3d27', '#9bcb3c', '#d65ac0'] },
  { id: 'glacier', name: 'Glacier', lines: 250, ground: '#cfe9f5', ray: '#dff2fa', ink: '#0d2b45', tray: '#1f5f94', side: '#134168', cell: '#184f7e', arrow: '#d4f0ff', btn: '#e2476b', btnd: '#a32746',
    blocks: ['', '#ffffff', '#5fd3ff', '#ff9ec4', '#ffd95a', '#ff5f6e', '#5fe0a8', '#b49cff'] },
  { id: 'clay', name: 'Clay', lines: 450, ground: '#e9d3bd', ray: '#f0dfcd', ink: '#3a2015', tray: '#8a5a44', side: '#63392a', cell: '#744835', arrow: '#f7dcc0', btn: '#46705c', btnd: '#2d4d3e',
    blocks: ['', '#e89a4f', '#6fa58c', '#f7e2a6', '#c94f3a', '#bcdcec', '#b9c24e', '#eeb0c4'] },
  { id: 'lantern', name: 'Lantern night', lines: 700, ground: '#2b1a2e', ray: '#38233b', ink: '#ffe9cf', tray: '#170c1a', side: '#0c050e', cell: '#26152a', arrow: '#ffb35c', btn: '#e8553f', btnd: '#a03222',
    blocks: ['', '#ffa53d', '#f0563f', '#fff0b8', '#d93f8c', '#7fb0ff', '#4fc7a4', '#b07be8'] },
];
export const themeById = id => THEMES.find(t => t.id === id) || THEMES[0];
/** Mixes a #rrggbb colour towards white (k > 0) or black (k < 0). */
export function shade(hex, k) {
  const to = k > 0 ? 255 : 0, a = Math.abs(k);
  return '#' + [1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - a) + to * a).toString(16).padStart(2, '0')).join('');
}
