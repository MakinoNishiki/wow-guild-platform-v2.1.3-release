-- REQ-245 公告插画。先执行 77，保留公告内容、修订号和操作凭据。
-- 数字编号与 js/updates.js 共用目录一致，包含原有 71、251、269。
BEGIN;
ALTER TABLE public.portal_updates
  DROP CONSTRAINT IF EXISTS portal_updates_art_check,
  ADD CONSTRAINT portal_updates_art_check CHECK (art IN (
    71,72,73, 65,66,70, 253,254,255, 259,260,261, 256,257,258,
    250,251,252, 262,263,264, 62,63,64, 265,266,267, 268,269,270,
    102,103,104,105, 577,581,1480, 1467,1468,1473
  ));
COMMIT;
