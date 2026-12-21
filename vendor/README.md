# vendor

Packages kept in the repo because npm does not carry the version we need.

- `xlsx-0.20.3.tgz`: SheetJS, the spreadsheet reader (price lists, TAFE timetables, knowledge uploads; server side only). Its maker stopped publishing to npm at 0.18.5, which has two known problems on a crafted file; the fixed releases are only at cdn.sheetjs.com. `package.json` points at this file, so `npm install` needs no outside host. To update: download the new `.tgz` from cdn.sheetjs.com, put it here, `npm install ./vendor/<file>`, delete the old one.
