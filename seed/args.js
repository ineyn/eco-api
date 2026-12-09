// Розбір аргументів командного рядка: --station KYIV_001 --year 2025
export function parseArgs(argv = process.argv.slice(2)) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i].startsWith('--')) out[argv[i].slice(2)] = argv[i + 1];
  }
  return { station: out.station || 'KYIV_001', year: Number(out.year || 2025) };
}
