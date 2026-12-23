BEGIN;

ALTER TABLE "User" ADD COLUMN "teacherRequested" BOOLEAN NOT NULL DEFAULT false;

INSERT INTO "Club" ("id", "name", "joinCode")
VALUES ('system-parents', 'Parents', 'system:parents:no-invite')
ON CONFLICT ("id") DO NOTHING;

DELETE FROM "ClubMembership" m USING "User" u
WHERE m."userId" = u.id AND u.role = 'PARENT' AND m."clubId" <> 'system-parents';

INSERT INTO "ClubMembership" ("userId", "clubId")
SELECT id, 'system-parents' FROM "User" WHERE role = 'PARENT'
ON CONFLICT ("userId", "clubId") DO NOTHING;

UPDATE "User" SET "clubId" = 'system-parents' WHERE role = 'PARENT';

CREATE FUNCTION enforce_parent_club_membership() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    member_role "Role";
BEGIN
    SELECT role INTO member_role FROM "User" WHERE id = NEW."userId" FOR SHARE;
    IF (NEW."clubId" = 'system-parents') <> (member_role = 'PARENT') THEN
        RAISE EXCEPTION 'Only parents belong to the Parents club' USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER parent_club_membership_guard
BEFORE INSERT OR UPDATE OF "userId", "clubId" ON "ClubMembership"
FOR EACH ROW EXECUTE FUNCTION enforce_parent_club_membership();

CREATE FUNCTION enforce_parent_role_membership() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM "ClubMembership"
        WHERE "userId" = NEW.id AND ("clubId" = 'system-parents') <> (NEW.role = 'PARENT')
    ) THEN
        RAISE EXCEPTION 'Remove incompatible club memberships before changing role' USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER parent_role_membership_guard
BEFORE UPDATE OF role ON "User" FOR EACH ROW
WHEN ((OLD.role = 'PARENT') <> (NEW.role = 'PARENT'))
EXECUTE FUNCTION enforce_parent_role_membership();

COMMIT;
