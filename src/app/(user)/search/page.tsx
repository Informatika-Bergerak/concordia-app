import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  MapPin,
  MessageSquareText,
  SearchX,
  UserRound,
  Users,
  UsersRound,
} from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { RoleBadge } from "@/components/ui/role-badge";
import { PostCard } from "@/components/forum/post-card";
import { FriendRequestButton } from "@/components/friends/friend-request-button";
import { PersonHistoryLink } from "@/components/search/person-history-link";
import { SearchForm } from "@/components/search/search-form";
import { SearchHistory } from "@/components/search/search-history";
import { requireRole } from "@/lib/auth/guards";
import { searchPosts } from "@/modules/forum/queries";
import { getSuggestedPeople, searchPeople } from "@/modules/friends/queries";
import { getAdminNews } from "@/modules/news/queries";
import {
  getExploreGroups,
  getTrendingHashtags,
  getUpcomingSearchEvents,
  searchEvents,
  searchGroups,
  type SearchEventItem,
  type SearchGroupItem,
} from "@/modules/search/queries";
import friendStyles from "@/components/friends/friends.module.css";
import styles from "./search.module.css";

type SearchTab = "all" | "posts" | "groups" | "events" | "people";

const TAB_CONFIG: ReadonlyArray<{ id: SearchTab; label: string }> = [
  { id: "all", label: "Explore" },
  { id: "posts", label: "Threads" },
  { id: "groups", label: "Group" },
  { id: "events", label: "Event" },
  { id: "people", label: "Person" },
];

const FALLBACK_TOPICS = ["#kampus", "Informatika", "Seminar", "Beasiswa", "UKM"];
const PREVIEW_LIMIT = 4;

function normalizeTab(value?: string): SearchTab {
  if (value === "posts" || value === "groups" || value === "events" || value === "people") {
    return value;
  }
  return "all";
}

function buildSearchHref(query: string, tab: SearchTab): string {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (tab !== "all") params.set("tab", tab);
  const serialized = params.toString();
  return serialized ? `/search?${serialized}` : "/search";
}

function formatEventDateBadge(isoDate: string): { month: string; day: string } {
  const parsed = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) {
    return { month: "EVT", day: "--" };
  }
  const month = new Intl.DateTimeFormat("id-ID", { month: "short", timeZone: "UTC" })
    .format(parsed)
    .toUpperCase();
  const day = String(parsed.getUTCDate()).padStart(2, "0");
  return { month, day };
}

function PersonResult({ person }: { person: Awaited<ReturnType<typeof searchPeople>>[number] }) {
  const subtitle = person.jurusan
    ? `${person.userType === "DOSEN" ? "Dosen" : "Mahasiswa"} ${person.jurusan}`
    : `@${person.username}`;

  return (
    <article className={`${friendStyles.person} ${styles.personCard}`}>
      <PersonHistoryLink
        href={`/profil/${person.id}`}
        name={person.name}
        subtitle={subtitle}
        className={friendStyles.personLink}
        ariaLabel={`Lihat profil ${person.name}`}
      >
        {person.fotoProfil ? (
          // URL berasal dari metadata foto yang sudah divalidasi server.
          // eslint-disable-next-line @next/next/no-img-element
          <img className={friendStyles.avatar} src={person.fotoProfil} alt={`Foto profil ${person.name}`} />
        ) : (
          <Avatar name={person.name} size={46} />
        )}
        <div className={friendStyles.copy}>
          <strong>{person.name}</strong>
          <span>{subtitle}</span>
          <RoleBadge role={person.role} userType={person.userType} />
        </div>
      </PersonHistoryLink>
      <FriendRequestButton userId={person.id} initialRelation={person.relation} />
    </article>
  );
}

function GroupResult({ group }: { group: SearchGroupItem }) {
  const href = group.isMember ? `/grup/${group.id}` : "/grup";
  const statusLabel = group.isMember
    ? "Bergabung"
    : group.isPending
      ? "Menunggu"
      : group.visibility === "PUBLIC"
        ? "Publik"
        : "Privat";
  const statusClass = group.isMember
    ? styles.statusJoined
    : group.isPending
      ? styles.statusPending
      : styles.statusNeutral;

  return (
    <article className={styles.entityCard}>
      <Link href={href} className={styles.entityMain}>
        <div className={styles.entityIconBox}>
          {group.photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={group.photo} alt={group.name} className={styles.entityPhoto} />
          ) : (
            <UsersRound size={22} aria-hidden="true" />
          )}
        </div>
        <div className={styles.entityBody}>
          <div className={styles.entityTitleRow}>
            <strong className={styles.entityTitle}>{group.name}</strong>
            <span className={`${styles.statusPill} ${statusClass}`}>{statusLabel}</span>
          </div>
          <p className={styles.entityDesc}>
            {group.description?.trim() || "Komunitas mahasiswa dan civitas akademika Concordia."}
          </p>
          <div className={styles.entityMeta}>
            <span>
              <Users size={13} aria-hidden="true" />
              {group.memberCount} anggota
            </span>
          </div>
        </div>
      </Link>
      <Link href={href} className={styles.entityAction}>
        <span>{group.isMember ? "Buka" : "Lihat"}</span>
        <ArrowRight size={14} aria-hidden="true" />
      </Link>
    </article>
  );
}

function EventResult({ event }: { event: SearchEventItem }) {
  const { month, day } = formatEventDateBadge(event.startDate);

  return (
    <article className={styles.entityCard}>
      <Link href="/event" className={styles.entityMain}>
        <div className={styles.dateBadge} aria-hidden="true">
          <span className={styles.dateMonth}>{month}</span>
          <strong className={styles.dateDay}>{day}</strong>
        </div>
        <div className={styles.entityBody}>
          <div className={styles.entityTitleRow}>
            <strong className={styles.entityTitle}>{event.title}</strong>
            <span
              className={`${styles.statusPill} ${
                event.status === "CANCELLED" ? styles.statusCancelled : styles.statusNeutral
              }`}
            >
              {event.status === "CANCELLED" ? "Dibatalkan" : event.isOnline ? "Online" : "Offline"}
            </span>
          </div>
          <p className={styles.entityDesc}>{event.description}</p>
          <div className={styles.entityMeta}>
            <span className={styles.categoryChip}>{event.category}</span>
            <span>
              <MapPin size={13} aria-hidden="true" />
              {event.location}
            </span>
            <span>
              <Users size={13} aria-hidden="true" />
              {event.participantCount} peserta
            </span>
          </div>
        </div>
      </Link>
      <Link href="/event" className={styles.entityAction}>
        <span>Detail</span>
        <ArrowRight size={14} aria-hidden="true" />
      </Link>
    </article>
  );
}

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; tab?: string }>;
}) {
  const { user } = await requireRole(["USER", "MODERATOR", "ADMIN"]);
  const params = await searchParams;
  const query = (params.q ?? "").trim().slice(0, 80);
  const activeTab = normalizeTab(params.tab);

  const [posts, people, groups, events, newsItems, trendingHashtags, exploreGroups, upcomingEvents, suggestedPeople] =
    query
      ? await Promise.all([
          searchPosts(query),
          searchPeople(query),
          searchGroups(query),
          searchEvents(query),
          Promise.resolve([]),
          Promise.resolve([]),
          Promise.resolve([]),
          Promise.resolve([]),
          Promise.resolve([]),
        ])
      : await Promise.all([
          Promise.resolve([]),
          Promise.resolve([]),
          Promise.resolve([]),
          Promise.resolve([]),
          activeTab === "all" ? getAdminNews() : Promise.resolve([]),
          activeTab === "posts" ? getTrendingHashtags(6) : Promise.resolve([]),
          activeTab === "groups" ? getExploreGroups(6) : Promise.resolve([]),
          activeTab === "events" ? getUpcomingSearchEvents(6) : Promise.resolve([]),
          activeTab === "people" ? getSuggestedPeople(6) : Promise.resolve([]),
        ]);

  const counts: Record<SearchTab, number> = {
    all: posts.length + groups.length + events.length + people.length,
    posts: posts.length,
    groups: groups.length,
    events: events.length,
    people: people.length,
  };

  const quickTopics = trendingHashtags.length > 0
    ? trendingHashtags.map((item) => item.tag)
    : FALLBACK_TOPICS;

  const showPosts = activeTab === "all" ? posts.length > 0 : activeTab === "posts";
  const showPeople = activeTab === "all" ? people.length > 0 : activeTab === "people";
  const showGroups = activeTab === "all" ? groups.length > 0 : activeTab === "groups";
  const showEvents = activeTab === "all" ? events.length > 0 : activeTab === "events";

  const visiblePosts = activeTab === "all" ? posts.slice(0, PREVIEW_LIMIT) : posts;
  const visiblePeople = activeTab === "all" ? people.slice(0, PREVIEW_LIMIT) : people;
  const visibleGroups = activeTab === "all" ? groups.slice(0, PREVIEW_LIMIT) : groups;
  const visibleEvents = activeTab === "all" ? events.slice(0, PREVIEW_LIMIT) : events;

  return (
    <div className={styles.page}>
      <header className={styles.hero}>
        <div className={styles.heroTop}>
          <Link href="/beranda" className={styles.backButton} aria-label="Kembali ke beranda">
            <ArrowLeft size={26} strokeWidth={2.5} aria-hidden="true" />
          </Link>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/logo-full.svg" alt="Concordia" className={styles.logo} />
          <div className={styles.heroSpacer} aria-hidden="true" />
        </div>

        <SearchForm initialQuery={query} activeTab={activeTab} />

        <nav className={styles.tabs} aria-label="Kategori pencarian">
          {TAB_CONFIG.map(({ id, label }) => {
            const isActive = activeTab === id;
            return (
              <Link
                key={id}
                href={buildSearchHref(query, id)}
                aria-current={isActive ? "page" : undefined}
                className={isActive ? styles.tabActive : styles.tab}
              >
                <span>{label}</span>
                {query && <span className={styles.tabCount}>{counts[id]}</span>}
              </Link>
            );
          })}
        </nav>
      </header>

      {query ? (
        <div className={styles.results}>
          <div className={styles.resultsSummary}>
            <p>
              <strong>{counts[activeTab]}</strong> hasil untuk{" "}
              <span className={styles.queryHighlight}>“{query}”</span>
            </p>
            <Link href="/search" className={styles.resetLink}>
              Reset
            </Link>
          </div>

          {counts[activeTab] === 0 ? (
            <section className={styles.emptyState}>
              <div className={styles.emptyIconCircle} aria-hidden="true">
                <SearchX size={26} />
              </div>
              <h2>
                {activeTab === "all"
                  ? `Tidak ada hasil untuk “${query}”`
                  : `Tidak ada hasil di ${TAB_CONFIG.find((t) => t.id === activeTab)?.label}`}
              </h2>
              <p>Coba kata kunci lain atau lihat kategori pencarian lainnya.</p>
              <div className={styles.emptyActions}>
                {activeTab !== "all" && counts.all > 0 && (
                  <Link href={buildSearchHref(query, "all")} className={styles.primaryCta}>
                    Lihat Semua ({counts.all})
                  </Link>
                )}
                <Link href="/search" className={styles.secondaryCta}>
                  Kembali ke Explore
                </Link>
              </div>
            </section>
          ) : (
            <>
              {showPosts && (
                <section className={styles.section} aria-labelledby="posts-heading">
                  <div className={styles.sectionHeading}>
                    <div className={styles.sectionHeadingLeft}>
                      <MessageSquareText size={17} className={styles.headingIcon} aria-hidden="true" />
                      <h2 id="posts-heading">Threads</h2>
                      <span className={styles.countPill}>{posts.length}</span>
                    </div>
                    {activeTab === "all" && posts.length > PREVIEW_LIMIT && (
                      <Link href={buildSearchHref(query, "posts")} className={styles.seeAllLink}>
                        Lihat semua <ArrowRight size={14} aria-hidden="true" />
                      </Link>
                    )}
                  </div>
                  <div className={styles.cardStack}>
                    {visiblePosts.map((post) => (
                      <PostCard key={post.id} post={post} viewerRole={user.role} viewerId={user.id} />
                    ))}
                  </div>
                </section>
              )}

              {showPeople && (
                <section className={styles.section} aria-labelledby="people-heading">
                  <div className={styles.sectionHeading}>
                    <div className={styles.sectionHeadingLeft}>
                      <UserRound size={17} className={styles.headingIcon} aria-hidden="true" />
                      <h2 id="people-heading">Person</h2>
                      <span className={styles.countPill}>{people.length}</span>
                    </div>
                    {activeTab === "all" && people.length > PREVIEW_LIMIT && (
                      <Link href={buildSearchHref(query, "people")} className={styles.seeAllLink}>
                        Lihat semua <ArrowRight size={14} aria-hidden="true" />
                      </Link>
                    )}
                  </div>
                  <div className={styles.cardStack}>
                    {visiblePeople.map((person) => (
                      <PersonResult key={person.id} person={person} />
                    ))}
                  </div>
                </section>
              )}

              {showGroups && (
                <section className={styles.section} aria-labelledby="groups-heading">
                  <div className={styles.sectionHeading}>
                    <div className={styles.sectionHeadingLeft}>
                      <UsersRound size={17} className={styles.headingIcon} aria-hidden="true" />
                      <h2 id="groups-heading">Group</h2>
                      <span className={styles.countPill}>{groups.length}</span>
                    </div>
                    {activeTab === "all" && groups.length > PREVIEW_LIMIT && (
                      <Link href={buildSearchHref(query, "groups")} className={styles.seeAllLink}>
                        Lihat semua <ArrowRight size={14} aria-hidden="true" />
                      </Link>
                    )}
                  </div>
                  <div className={styles.cardStack}>
                    {visibleGroups.map((group) => (
                      <GroupResult key={group.id} group={group} />
                    ))}
                  </div>
                </section>
              )}

              {showEvents && (
                <section className={styles.section} aria-labelledby="events-heading">
                  <div className={styles.sectionHeading}>
                    <div className={styles.sectionHeadingLeft}>
                      <CalendarDays size={17} className={styles.headingIcon} aria-hidden="true" />
                      <h2 id="events-heading">Event</h2>
                      <span className={styles.countPill}>{events.length}</span>
                    </div>
                    {activeTab === "all" && events.length > PREVIEW_LIMIT && (
                      <Link href={buildSearchHref(query, "events")} className={styles.seeAllLink}>
                        Lihat semua <ArrowRight size={14} aria-hidden="true" />
                      </Link>
                    )}
                  </div>
                  <div className={styles.cardStack}>
                    {visibleEvents.map((event) => (
                      <EventResult key={event.id} event={event} />
                    ))}
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      ) : (
        <div className={styles.landing}>
          {activeTab === "all" && (
            <>
              <section className={styles.newsSection} aria-labelledby="news-heading">
                <h1 id="news-heading" className={styles.landingHeading}>Berita Hari Ini</h1>
                {newsItems.length > 0 ? (
                  <div className={styles.newsList}>
                    {newsItems.slice(0, 3).map((item) => (
                      <article key={item.id} className={styles.newsRow}>
                        <strong>{item.title}</strong>
                        <p className={styles.newsSummary}>
                          <span className={styles.newsAvatar} aria-hidden="true">
                            <UserRound size={14} fill="currentColor" strokeWidth={1.6} />
                          </span>
                          <span>{item.content?.trim() || `${item.authorName} (${item.timeAgo})`}</span>
                        </p>
                      </article>
                    ))}
                  </div>
                ) : (
                  <p className={styles.empty}>Belum ada berita hari ini.</p>
                )}
              </section>

              <SearchHistory />
            </>
          )}

          {activeTab === "posts" && (
            <section className={styles.discoverSection} aria-labelledby="discover-posts-heading">
              <div className={styles.sectionHeading}>
                <h2 id="discover-posts-heading">Topik Populer di Threads</h2>
              </div>
              <div className={styles.chipGrid}>
                {quickTopics.map((topic) => (
                  <Link
                    key={topic}
                    href={buildSearchHref(topic, "posts")}
                    className={styles.topicChip}
                  >
                    {topic}
                  </Link>
                ))}
              </div>
            </section>
          )}

          {activeTab === "groups" && (
            <section className={styles.section} aria-labelledby="discover-groups-heading">
              <div className={styles.sectionHeading}>
                <div className={styles.sectionHeadingLeft}>
                  <UsersRound size={17} className={styles.headingIcon} aria-hidden="true" />
                  <h2 id="discover-groups-heading">Jelajahi Group</h2>
                </div>
                <Link href="/grup" className={styles.seeAllLink}>
                  Semua Group <ArrowRight size={14} aria-hidden="true" />
                </Link>
              </div>
              {exploreGroups.length > 0 ? (
                <div className={styles.cardStack}>
                  {exploreGroups.map((group) => (
                    <GroupResult key={group.id} group={group} />
                  ))}
                </div>
              ) : (
                <p className={styles.empty}>Belum ada grup publik untuk ditampilkan.</p>
              )}
            </section>
          )}

          {activeTab === "events" && (
            <section className={styles.section} aria-labelledby="discover-events-heading">
              <div className={styles.sectionHeading}>
                <div className={styles.sectionHeadingLeft}>
                  <CalendarDays size={17} className={styles.headingIcon} aria-hidden="true" />
                  <h2 id="discover-events-heading">Event Mendatang</h2>
                </div>
                <Link href="/event" className={styles.seeAllLink}>
                  Semua Event <ArrowRight size={14} aria-hidden="true" />
                </Link>
              </div>
              {upcomingEvents.length > 0 ? (
                <div className={styles.cardStack}>
                  {upcomingEvents.map((event) => (
                    <EventResult key={event.id} event={event} />
                  ))}
                </div>
              ) : (
                <p className={styles.empty}>Belum ada event mendatang saat ini.</p>
              )}
            </section>
          )}

          {activeTab === "people" && (
            <section className={styles.section} aria-labelledby="discover-people-heading">
              <div className={styles.sectionHeading}>
                <div className={styles.sectionHeadingLeft}>
                  <UserRound size={17} className={styles.headingIcon} aria-hidden="true" />
                  <h2 id="discover-people-heading">Rekomendasi Person</h2>
                </div>
                <Link href="/teman" className={styles.seeAllLink}>
                  Halaman Teman <ArrowRight size={14} aria-hidden="true" />
                </Link>
              </div>
              {suggestedPeople.length > 0 ? (
                <div className={styles.cardStack}>
                  {suggestedPeople.map((person) => (
                    <PersonResult key={person.id} person={person} />
                  ))}
                </div>
              ) : (
                <p className={styles.empty}>Ketik nama, username, atau jurusan untuk mencari orang.</p>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
