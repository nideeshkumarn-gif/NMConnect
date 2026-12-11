import { useEffect, useState } from "react";
const read = () => location.hash.replace(/^#\/?/, "") || "home";
/** Tiny hash router: #/book/PET_CT_FDG → ["book", "PET_CT_FDG"]. Works offline and from the home screen. */
export function useRoute() {
    const [path, setPath] = useState(read);
    useEffect(() => {
        const on = () => { setPath(read()); window.scrollTo(0, 0); };
        window.addEventListener("hashchange", on);
        return () => window.removeEventListener("hashchange", on);
    }, []);
    return path.split("/").map(decodeURIComponent);
}
let depth = 0;
export function go(path, replace = false) {
    const url = "#/" + path;
    if (replace)
        location.replace(url);
    else {
        depth++;
        location.hash = url;
    }
}
export function back(fallback = "home") {
    if (depth > 0) {
        depth--;
        history.back();
    }
    else
        go(fallback, true);
}
/** Top-level tabs reset the back stack. */
export function tab(path) {
    depth = 0;
    location.replace("#/" + path);
}
