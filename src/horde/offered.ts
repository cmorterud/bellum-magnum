// Whether the website lists Last Trench. On trial: only where the address has
// ?horde, until Cody has played it on the live site (2027-01-02). To give it to
// everybody, turn this on and write its line for the website (whats-new/README.md).
export const hordeForEverybody: boolean = false;

export const hordeListed = (search: string, everybody = hordeForEverybody) => everybody || new URLSearchParams(search).has("horde");
