-- What a person chose to put behind a highlight's card and audiogram: "#rrggbb" or "photo:<id>". Null keeps its `colour`.

ALTER TABLE highlights ADD COLUMN background TEXT;
