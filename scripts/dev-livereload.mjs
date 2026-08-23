import path from "node:path";
import livereload from "livereload";

const server = livereload.createServer({
  exts: ["ejs", "css", "js"],
  delay: 150,
});

server.watch([
  path.join(process.cwd(), "views"),
  path.join(process.cwd(), "public"),
]);

console.log("Livereload watching views/ and public/.");
