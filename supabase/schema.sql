-- ============================================================
-- LetsTalk — Complete Supabase Schema
-- Project : lettalk 
-- Generated: 2026-04-07
-- ============================================================
-- Run this in your Supabase SQL Editor to recreate the full
-- schema from scratch (tables, indexes, functions, triggers,
-- RLS policies, storage buckets).
-- ============================================================

-- ────────────────────────────────────────────────────────────
-- 0. EXTENSIONS
-- ────────────────────────────────────────────────────────────
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";


-- ────────────────────────────────────────────────────────────
-- 1. TABLES  (public schema)
-- ────────────────────────────────────────────────────────────

-- profiles
CREATE TABLE IF NOT EXISTS public.profiles (
  id              UUID        PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username        TEXT        NOT NULL UNIQUE,
  display_name    TEXT,
  bio             TEXT,
  avatar_url      TEXT,
  is_online       BOOLEAN     DEFAULT FALSE,
  last_seen       TIMESTAMPTZ DEFAULT NOW(),
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW(),
  is_verified     BOOLEAN     DEFAULT FALSE,
  is_trusted      BOOLEAN     DEFAULT TRUE,
  verified_at     TIMESTAMPTZ
);

-- conversations
CREATE TABLE IF NOT EXISTS public.conversations (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  type            TEXT        NOT NULL,           -- 'direct' | 'group'
  name            TEXT,
  description     TEXT,
  avatar_url      TEXT,
  owner_id        UUID        REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_by      UUID        REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW(),
  last_message_at TIMESTAMPTZ DEFAULT NOW()
);

-- conversation_members
CREATE TABLE IF NOT EXISTS public.conversation_members (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID        NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  user_id         UUID        NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role            TEXT        NOT NULL DEFAULT 'member',  -- 'owner' | 'admin' | 'member'
  joined_at       TIMESTAMPTZ DEFAULT NOW(),
  last_read_at    TIMESTAMPTZ DEFAULT NOW(),
  is_muted        BOOLEAN     DEFAULT FALSE,
  UNIQUE (conversation_id, user_id)
);

-- messages
CREATE TABLE IF NOT EXISTS public.messages (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID        NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  sender_id       UUID        NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  content         TEXT,
  message_type    TEXT        NOT NULL DEFAULT 'text',  -- 'text'|'image'|'video'|'audio'|'document'|'voice'
  file_url        TEXT,
  file_name       TEXT,
  file_size       BIGINT,
  mime_type       TEXT,
  duration_seconds INT,
  thumbnail_url   TEXT,
  reply_to_id     UUID        REFERENCES public.messages(id) ON DELETE SET NULL,
  is_edited       BOOLEAN     DEFAULT FALSE,
  edited_at       TIMESTAMPTZ,
  is_deleted      BOOLEAN     DEFAULT FALSE,
  deleted_at      TIMESTAMPTZ,
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- message_reads
CREATE TABLE IF NOT EXISTS public.message_reads (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id  UUID        NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  user_id     UUID        NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  read_at     TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (message_id, user_id)
);

-- message_reactions
CREATE TABLE IF NOT EXISTS public.message_reactions (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id  UUID        NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  user_id     UUID        NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  emoji       TEXT        NOT NULL,
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (message_id, user_id, emoji)
);

-- call_logs
CREATE TABLE IF NOT EXISTS public.call_logs (
  id               UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id  UUID        REFERENCES public.conversations(id) ON DELETE SET NULL,
  caller_id        UUID        NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  call_type        TEXT        NOT NULL,     -- 'audio' | 'video'
  status           TEXT        NOT NULL,     -- 'ringing' | 'answered' | 'missed' | 'declined' | 'ended'
  started_at       TIMESTAMPTZ DEFAULT NOW(),
  answered_at      TIMESTAMPTZ,
  ended_at         TIMESTAMPTZ,
  duration_seconds INT
);

-- call_participants
CREATE TABLE IF NOT EXISTS public.call_participants (
  id        UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  call_id   UUID        NOT NULL REFERENCES public.call_logs(id) ON DELETE CASCADE,
  user_id   UUID        NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role      TEXT        DEFAULT 'participant',
  joined_at TIMESTAMPTZ,
  left_at   TIMESTAMPTZ,
  UNIQUE (call_id, user_id)
);

-- call_signals  (WebRTC signaling)
CREATE TABLE IF NOT EXISTS public.call_signals (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  call_id      UUID        NOT NULL REFERENCES public.call_logs(id) ON DELETE CASCADE,
  from_user_id UUID        NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  to_user_id   UUID        NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  signal_type  TEXT        NOT NULL,   -- 'offer' | 'answer' | 'ice-candidate' | 'end'
  payload      JSONB       NOT NULL,
  created_at   TIMESTAMPTZ DEFAULT NOW()
);

-- highlights  (24-hour stories)
CREATE TABLE IF NOT EXISTS public.highlights (
  id               UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          UUID        NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  content          TEXT,
  media_url        TEXT,
  media_type       TEXT,
  background_color TEXT        DEFAULT '#1a1a2e',
  expires_at       TIMESTAMPTZ DEFAULT (NOW() + INTERVAL '24 hours'),
  created_at       TIMESTAMPTZ DEFAULT NOW(),
  visibility       TEXT        NOT NULL DEFAULT 'public'  -- 'public' | 'buddies'
);

-- highlight_views
CREATE TABLE IF NOT EXISTS public.highlight_views (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  highlight_id UUID        NOT NULL REFERENCES public.highlights(id) ON DELETE CASCADE,
  viewer_id    UUID        NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  viewed_at    TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (highlight_id, viewer_id)
);

-- highlight_likes
CREATE TABLE IF NOT EXISTS public.highlight_likes (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  highlight_id UUID        NOT NULL REFERENCES public.highlights(id) ON DELETE CASCADE,
  user_id      UUID        NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at   TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (highlight_id, user_id)
);

-- highlight_replies
CREATE TABLE IF NOT EXISTS public.highlight_replies (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  highlight_id UUID        NOT NULL REFERENCES public.highlights(id) ON DELETE CASCADE,
  user_id      UUID        NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  content      TEXT        NOT NULL,
  created_at   TIMESTAMPTZ DEFAULT NOW()
);

-- buddies  (close-friends / buddy list)
CREATE TABLE IF NOT EXISTS public.buddies (
  id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID        NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  buddy_id   UUID        NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (user_id, buddy_id)
);

-- blocks
CREATE TABLE IF NOT EXISTS public.blocks (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  blocker_id  UUID        NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  blocked_id  UUID        NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (blocker_id, blocked_id)
);

-- invites
CREATE TABLE IF NOT EXISTS public.invites (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  inviter_id  UUID        NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  email       TEXT        NOT NULL,
  token       TEXT        NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(32), 'hex'),
  accepted    BOOLEAN     DEFAULT FALSE,
  expires_at  TIMESTAMPTZ DEFAULT (NOW() + INTERVAL '7 days'),
  created_at  TIMESTAMPTZ DEFAULT NOW()
);


-- ────────────────────────────────────────────────────────────
-- 2. INDEXES
-- ────────────────────────────────────────────────────────────

CREATE INDEX IF NOT EXISTS idx_profiles_username        ON public.profiles (username);
CREATE INDEX IF NOT EXISTS idx_conv_members_conv        ON public.conversation_members (conversation_id);
CREATE INDEX IF NOT EXISTS idx_conv_members_user        ON public.conversation_members (user_id);
CREATE INDEX IF NOT EXISTS idx_messages_conversation    ON public.messages (conversation_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_messages_sender          ON public.messages (sender_id);
CREATE INDEX IF NOT EXISTS idx_message_reads_message    ON public.message_reads (message_id);
CREATE INDEX IF NOT EXISTS idx_message_reads_user       ON public.message_reads (user_id);
CREATE INDEX IF NOT EXISTS idx_reactions_message        ON public.message_reactions (message_id);
CREATE INDEX IF NOT EXISTS idx_call_logs_caller         ON public.call_logs (caller_id);
CREATE INDEX IF NOT EXISTS idx_call_signals_call        ON public.call_signals (call_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_highlights_user          ON public.highlights (user_id, expires_at);
CREATE INDEX IF NOT EXISTS idx_buddies_user             ON public.buddies (user_id);
CREATE INDEX IF NOT EXISTS idx_blocks_blocker           ON public.blocks (blocker_id);
CREATE INDEX IF NOT EXISTS idx_blocks_blocked           ON public.blocks (blocked_id);


-- ────────────────────────────────────────────────────────────
-- 3. FUNCTIONS
-- ────────────────────────────────────────────────────────────

-- Auto-create profile after signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = 'public' AS $$
BEGIN
  INSERT INTO public.profiles (id, username, display_name, avatar_url)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'username',
             split_part(NEW.email, '@', 1) || '_' || substr(NEW.id::text, 1, 6)),
    COALESCE(NEW.raw_user_meta_data->>'display_name', split_part(NEW.email, '@', 1)),
    COALESCE(NEW.raw_user_meta_data->>'avatar_url', NULL)
  );
  RETURN NEW;
END;
$$;

-- Update updated_at timestamp
CREATE OR REPLACE FUNCTION public.update_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- Update conversation last_message_at on new message
CREATE OR REPLACE FUNCTION public.update_conversation_last_message()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  UPDATE public.conversations
  SET last_message_at = NEW.created_at, updated_at = NEW.created_at
  WHERE id = NEW.conversation_id;
  RETURN NEW;
END;
$$;

-- Check conversation membership
CREATE OR REPLACE FUNCTION public.is_member_of(p_conversation_id UUID, p_user_id UUID DEFAULT auth.uid())
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.conversation_members
    WHERE conversation_id = p_conversation_id AND user_id = p_user_id
  );
$$;

-- Check conversation admin/owner
CREATE OR REPLACE FUNCTION public.is_admin_of(p_conversation_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.conversation_members
    WHERE conversation_id = p_conversation_id
      AND user_id = auth.uid()
      AND role IN ('owner','admin')
  );
$$;

-- Alias: is_conversation_member
CREATE OR REPLACE FUNCTION public.is_conversation_member(p_conversation_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = 'public' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.conversation_members
    WHERE conversation_id = p_conversation_id AND user_id = auth.uid()
  );
$$;

-- Alias: is_conversation_admin
CREATE OR REPLACE FUNCTION public.is_conversation_admin(p_conversation_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = 'public' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.conversation_members
    WHERE conversation_id = p_conversation_id
      AND user_id = auth.uid()
      AND role IN ('owner', 'admin')
  );
$$;

-- Check call participation
CREATE OR REPLACE FUNCTION public.is_call_participant(p_call_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = 'public' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.call_participants
    WHERE call_id = p_call_id AND user_id = auth.uid()
  );
$$;

-- Check own highlight
CREATE OR REPLACE FUNCTION public.is_my_highlight(p_highlight_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = 'public' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.highlights
    WHERE id = p_highlight_id AND user_id = auth.uid()
  );
$$;

-- Get or create a direct conversation between two users
CREATE OR REPLACE FUNCTION public.get_or_create_direct_conversation(other_user_id UUID)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  conv_id UUID;
  current_user_id UUID := auth.uid();
BEGIN
  SELECT cm1.conversation_id INTO conv_id
  FROM public.conversation_members cm1
  JOIN public.conversation_members cm2 ON cm1.conversation_id = cm2.conversation_id
  JOIN public.conversations c ON c.id = cm1.conversation_id
  WHERE cm1.user_id = current_user_id
    AND cm2.user_id = other_user_id
    AND c.type = 'direct'
  LIMIT 1;

  IF conv_id IS NULL THEN
    INSERT INTO public.conversations (type, created_by, owner_id)
    VALUES ('direct', current_user_id, current_user_id)
    RETURNING id INTO conv_id;

    INSERT INTO public.conversation_members (conversation_id, user_id, role)
    VALUES (conv_id, current_user_id, 'member'),
           (conv_id, other_user_id,   'member');
  END IF;

  RETURN conv_id;
END;
$$;

-- Create a group conversation
CREATE OR REPLACE FUNCTION public.create_group_conversation(p_name TEXT, p_member_ids UUID[])
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  conv_id UUID;
  uid     UUID := auth.uid();
  mid     UUID;
BEGIN
  INSERT INTO public.conversations (type, name, created_by, owner_id)
  VALUES ('group', p_name, uid, uid)
  RETURNING id INTO conv_id;

  INSERT INTO public.conversation_members (conversation_id, user_id, role)
  VALUES (conv_id, uid, 'owner');

  FOREACH mid IN ARRAY p_member_ids LOOP
    IF mid <> uid THEN
      INSERT INTO public.conversation_members (conversation_id, user_id, role)
      VALUES (conv_id, mid, 'member')
      ON CONFLICT (conversation_id, user_id) DO NOTHING;
    END IF;
  END LOOP;

  RETURN conv_id;
END;
$$;

-- Leave a group (auto-promotes next owner)
CREATE OR REPLACE FUNCTION public.leave_group(p_conversation_id UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  uid       UUID := auth.uid();
  my_role   TEXT;
  new_owner UUID;
BEGIN
  SELECT role INTO my_role
  FROM public.conversation_members
  WHERE conversation_id = p_conversation_id AND user_id = uid;

  IF my_role = 'owner' THEN
    SELECT user_id INTO new_owner FROM public.conversation_members
    WHERE conversation_id = p_conversation_id AND user_id != uid AND role = 'admin'
    ORDER BY joined_at LIMIT 1;

    IF new_owner IS NULL THEN
      SELECT user_id INTO new_owner FROM public.conversation_members
      WHERE conversation_id = p_conversation_id AND user_id != uid
      ORDER BY joined_at LIMIT 1;
    END IF;

    IF new_owner IS NULL THEN
      DELETE FROM public.conversations WHERE id = p_conversation_id;
      RETURN;
    ELSE
      UPDATE public.conversations SET owner_id = new_owner WHERE id = p_conversation_id;
      UPDATE public.conversation_members SET role = 'owner'
      WHERE conversation_id = p_conversation_id AND user_id = new_owner;
    END IF;
  END IF;

  DELETE FROM public.conversation_members
  WHERE conversation_id = p_conversation_id AND user_id = uid;
END;
$$;

-- Soft-delete own account
CREATE OR REPLACE FUNCTION public.delete_my_account()
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  uid UUID := auth.uid();
BEGIN
  UPDATE public.messages
  SET content = '[deleted]', file_url = NULL, is_deleted = TRUE, deleted_at = NOW()
  WHERE sender_id = uid;

  DELETE FROM public.conversation_members WHERE user_id = uid;
  DELETE FROM public.highlights          WHERE user_id = uid;
  DELETE FROM public.profiles            WHERE id = uid;
  DELETE FROM auth.users                 WHERE id = uid;
END;
$$;

-- Lookup email by username (for invite flow)
CREATE OR REPLACE FUNCTION public.get_email_by_username(username_input TEXT)
RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  found_email TEXT;
BEGIN
  SELECT email INTO found_email FROM public.profiles WHERE username = username_input;
  RETURN found_email;
END;
$$;

-- Set verification status (admin use)
CREATE OR REPLACE FUNCTION public.set_user_verification(
  target_user_id UUID, verified BOOLEAN, trusted BOOLEAN
)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  UPDATE public.profiles
  SET is_verified = verified,
      is_trusted  = trusted,
      verified_at = CASE WHEN verified THEN NOW() ELSE NULL END
  WHERE id = target_user_id;
END;
$$;


-- ────────────────────────────────────────────────────────────
-- 4. TRIGGERS
-- ────────────────────────────────────────────────────────────

-- Auto-profile on signup
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Update profiles.updated_at
DROP TRIGGER IF EXISTS profiles_updated_at ON public.profiles;
CREATE TRIGGER profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- Update conversations.updated_at
DROP TRIGGER IF EXISTS conversations_updated_at ON public.conversations;
CREATE TRIGGER conversations_updated_at
  BEFORE UPDATE ON public.conversations
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- Update conversation.last_message_at on new message
DROP TRIGGER IF EXISTS on_message_insert ON public.messages;
CREATE TRIGGER on_message_insert
  AFTER INSERT ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.update_conversation_last_message();


-- ────────────────────────────────────────────────────────────
-- 5. ROW LEVEL SECURITY
-- ────────────────────────────────────────────────────────────

ALTER TABLE public.profiles             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversation_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.message_reads        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.message_reactions    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.call_logs            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.call_participants    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.call_signals         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.highlights           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.highlight_views      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.highlight_likes      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.highlight_replies    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.buddies              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blocks               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invites              ENABLE ROW LEVEL SECURITY;

-- profiles
CREATE POLICY profiles_select_all  ON public.profiles FOR SELECT TO authenticated USING (true);
CREATE POLICY profiles_insert_own  ON public.profiles FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);
CREATE POLICY profiles_update_own  ON public.profiles FOR UPDATE TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);
CREATE POLICY profiles_delete_own  ON public.profiles FOR DELETE TO authenticated USING (auth.uid() = id);

-- conversations
CREATE POLICY conv_select  ON public.conversations FOR SELECT TO authenticated USING (is_member_of(id, auth.uid()));
CREATE POLICY conv_insert  ON public.conversations FOR INSERT TO authenticated WITH CHECK (created_by = auth.uid());
CREATE POLICY conv_update  ON public.conversations FOR UPDATE TO authenticated USING (is_admin_of(id));
CREATE POLICY conv_delete  ON public.conversations FOR DELETE TO authenticated USING (owner_id = auth.uid());

-- conversation_members
CREATE POLICY cm_select ON public.conversation_members FOR SELECT TO authenticated
  USING ((user_id = auth.uid()) OR is_member_of(conversation_id, auth.uid()));

CREATE POLICY cm_insert ON public.conversation_members FOR INSERT TO authenticated
  WITH CHECK (
    (user_id = auth.uid()) OR
    (EXISTS (SELECT 1 FROM public.conversation_members cm2
             WHERE cm2.conversation_id = conversation_members.conversation_id
               AND cm2.user_id = auth.uid()
               AND cm2.role IN ('owner','admin'))) OR
    (EXISTS (SELECT 1 FROM public.conversations c
             WHERE c.id = conversation_members.conversation_id AND c.created_by = auth.uid()))
  );

CREATE POLICY cm_update ON public.conversation_members FOR UPDATE TO authenticated
  USING (
    (user_id = auth.uid()) OR
    (is_member_of(conversation_id, auth.uid()) AND
     EXISTS (SELECT 1 FROM public.conversation_members cx
             WHERE cx.conversation_id = conversation_members.conversation_id
               AND cx.user_id = auth.uid()
               AND cx.role IN ('owner','admin')))
  );

CREATE POLICY cm_delete ON public.conversation_members FOR DELETE TO authenticated
  USING (
    (user_id = auth.uid()) OR
    (is_member_of(conversation_id, auth.uid()) AND
     EXISTS (SELECT 1 FROM public.conversation_members cx
             WHERE cx.conversation_id = conversation_members.conversation_id
               AND cx.user_id = auth.uid()
               AND cx.role IN ('owner','admin')))
  );

-- messages
CREATE POLICY msg_select ON public.messages FOR SELECT TO authenticated USING (is_member_of(conversation_id, auth.uid()));
CREATE POLICY msg_insert ON public.messages FOR INSERT TO authenticated WITH CHECK ((sender_id = auth.uid()) AND is_member_of(conversation_id, auth.uid()));
CREATE POLICY msg_update ON public.messages FOR UPDATE TO authenticated USING (sender_id = auth.uid()) WITH CHECK (sender_id = auth.uid());
CREATE POLICY msg_delete ON public.messages FOR DELETE TO authenticated USING (sender_id = auth.uid());

-- message_reads
CREATE POLICY mreads_select ON public.message_reads FOR SELECT TO authenticated
  USING (
    (user_id = auth.uid()) OR
    (EXISTS (SELECT 1 FROM public.messages m JOIN public.conversation_members cm ON cm.conversation_id = m.conversation_id
             WHERE m.id = message_reads.message_id AND cm.user_id = auth.uid()))
  );
CREATE POLICY mreads_insert ON public.message_reads FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());

-- message_reactions
CREATE POLICY mr_select ON public.message_reactions FOR SELECT TO authenticated
  USING (is_member_of((SELECT conversation_id FROM public.messages WHERE id = message_reactions.message_id), auth.uid()));
CREATE POLICY mr_insert ON public.message_reactions FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY mr_delete ON public.message_reactions FOR DELETE TO authenticated USING (user_id = auth.uid());

-- call_logs
CREATE POLICY calls_select ON public.call_logs FOR SELECT USING ((caller_id = auth.uid()) OR is_call_participant(id));
CREATE POLICY calls_insert ON public.call_logs FOR INSERT TO authenticated WITH CHECK (caller_id = auth.uid());
CREATE POLICY calls_update ON public.call_logs FOR UPDATE USING ((caller_id = auth.uid()) OR is_call_participant(id));

-- call_participants
CREATE POLICY callpart_select ON public.call_participants FOR SELECT USING (is_call_participant(call_id));
CREATE POLICY callpart_insert ON public.call_participants FOR INSERT
  WITH CHECK (
    (user_id = auth.uid()) OR
    (EXISTS (SELECT 1 FROM public.call_logs WHERE call_logs.id = call_participants.call_id AND call_logs.caller_id = auth.uid()))
  );
CREATE POLICY callpart_update ON public.call_participants FOR UPDATE TO authenticated USING (user_id = auth.uid());

-- call_signals
CREATE POLICY signals_select ON public.call_signals FOR SELECT TO authenticated USING ((from_user_id = auth.uid()) OR (to_user_id = auth.uid()));
CREATE POLICY signals_insert ON public.call_signals FOR INSERT TO authenticated WITH CHECK (from_user_id = auth.uid());

-- highlights
CREATE POLICY hl_select ON public.highlights FOR SELECT TO authenticated
  USING (
    (expires_at > NOW()) AND (
      (user_id = auth.uid()) OR
      (visibility = 'public') OR
      (visibility = 'buddies' AND EXISTS (
        SELECT 1 FROM public.buddies
        WHERE buddies.user_id = highlights.user_id AND buddies.buddy_id = auth.uid()
      ))
    )
  );
CREATE POLICY hl_insert ON public.highlights FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY hl_update ON public.highlights FOR UPDATE TO authenticated USING (user_id = auth.uid());
CREATE POLICY hl_delete ON public.highlights FOR DELETE TO authenticated USING (user_id = auth.uid());

-- highlight_views
CREATE POLICY hlv_select ON public.highlight_views FOR SELECT
  USING ((viewer_id = auth.uid()) OR is_my_highlight(highlight_id));
CREATE POLICY hlv_insert ON public.highlight_views FOR INSERT TO authenticated WITH CHECK (viewer_id = auth.uid());

-- highlight_likes
CREATE POLICY hl_likes_select ON public.highlight_likes FOR SELECT TO authenticated USING (true);
CREATE POLICY hl_likes_insert ON public.highlight_likes FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY hl_likes_delete ON public.highlight_likes FOR DELETE TO authenticated USING (user_id = auth.uid());

-- highlight_replies
CREATE POLICY hl_replies_select ON public.highlight_replies FOR SELECT TO authenticated USING (true);
CREATE POLICY hl_replies_insert ON public.highlight_replies FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY hl_replies_delete ON public.highlight_replies FOR DELETE TO authenticated USING (user_id = auth.uid());

-- buddies
CREATE POLICY buddies_select ON public.buddies FOR SELECT TO authenticated USING ((user_id = auth.uid()) OR (buddy_id = auth.uid()));
CREATE POLICY buddies_insert ON public.buddies FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY buddies_delete ON public.buddies FOR DELETE TO authenticated USING (user_id = auth.uid());

-- blocks
CREATE POLICY blocks_select ON public.blocks FOR SELECT TO authenticated USING ((blocker_id = auth.uid()) OR (blocked_id = auth.uid()));
CREATE POLICY blocks_insert ON public.blocks FOR INSERT TO authenticated WITH CHECK (blocker_id = auth.uid());
CREATE POLICY blocks_delete ON public.blocks FOR DELETE TO authenticated USING (blocker_id = auth.uid());

-- invites
CREATE POLICY invites_select ON public.invites FOR SELECT TO authenticated USING (inviter_id = auth.uid());
CREATE POLICY invites_insert ON public.invites FOR INSERT TO authenticated WITH CHECK (inviter_id = auth.uid());
CREATE POLICY invites_update ON public.invites FOR UPDATE TO authenticated USING (inviter_id = auth.uid());
CREATE POLICY invites_delete ON public.invites FOR DELETE TO authenticated USING (inviter_id = auth.uid());


-- ────────────────────────────────────────────────────────────
-- 6. STORAGE BUCKETS
-- ────────────────────────────────────────────────────────────

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  (
    'avatars', 'avatars', TRUE, 5242880,
    ARRAY['image/jpeg','image/png','image/webp','image/gif']
  ),
  (
    'chat-media', 'chat-media', FALSE, 104857600,
    ARRAY[
      'image/jpeg','image/png','image/webp','image/gif',
      'video/mp4','video/webm','video/quicktime',
      'audio/mpeg','audio/ogg','audio/wav','audio/webm',
      'application/pdf','application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'text/plain','application/zip'
    ]
  ),
  (
    'highlights', 'highlights', TRUE, 52428800,
    ARRAY['image/jpeg','image/png','image/webp','video/mp4','video/webm']
  )
ON CONFLICT (id) DO NOTHING;


-- ────────────────────────────────────────────────────────────
-- 7. STORAGE OBJECT POLICIES
-- ────────────────────────────────────────────────────────────

-- avatars: public read, owner-only write
CREATE POLICY avatars_public_read  ON storage.objects FOR SELECT USING (bucket_id = 'avatars');
CREATE POLICY avatars_owner_insert ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY avatars_owner_update ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY avatars_owner_delete ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);

-- chat-media: authenticated read/write, uploader-only delete
CREATE POLICY chatmedia_auth_read   ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'chat-media');
CREATE POLICY chatmedia_auth_insert ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'chat-media');
CREATE POLICY chatmedia_auth_delete ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'chat-media' AND (storage.foldername(name))[2] = auth.uid()::text);

-- highlights: authenticated read/write, owner-only delete
CREATE POLICY highlights_auth_read   ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'highlights');
CREATE POLICY highlights_auth_insert ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'highlights' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY highlights_auth_delete ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'highlights' AND (storage.foldername(name))[1] = auth.uid()::text);


-- ────────────────────────────────────────────────────────────
-- 8. REALTIME  (enable in Supabase Dashboard > Database > Replication)
-- ────────────────────────────────────────────────────────────
-- Tables that need Realtime enabled:
--   messages, message_reads, message_reactions,
--   conversation_members, conversations,
--   call_signals, call_logs, profiles
-- ────────────────────────────────────────────────────────────
