export const guidePath = "/poradnik";
export const feedPath = `${guidePath}/rss.xml`;
export const articlePath = (slug: string) => `${guidePath}/${slug}`;
