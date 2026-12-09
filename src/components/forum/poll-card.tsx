"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { Check, ChevronDown, ChevronUp, LoaderCircle, Users, Vote } from "lucide-react";
import { voteForumPollAction } from "@/modules/forum/actions";
import type { FeedPost } from "@/modules/forum/types";
import styles from "./post-card.module.css";

type Poll = NonNullable<FeedPost["poll"]>;

export function PollCard({ poll }: { poll: Poll }) {
  const [options, setOptions] = useState(poll.options);
  const [voters, setVoters] = useState(poll.voters ?? []);
  const [selected, setSelected] = useState(poll.viewerOptionId);
  const [showVoters, setShowVoters] = useState(false);
  const [pending, startTransition] = useTransition();
  const totalVotes = options.reduce((total, option) => total + option.votes, 0);

  useEffect(() => {
    setOptions(poll.options);
    setVoters(poll.voters ?? []);
  }, [poll.options, poll.voters]);

  useEffect(() => {
    setSelected(poll.viewerOptionId);
  }, [poll.viewerOptionId]);

  function vote(optionId: string) {
    if (pending) return;
    startTransition(async () => {
      const result = await voteForumPollAction({ pollId: Number(poll.id), optionId: Number(optionId) });
      if (!result.ok) return;
      setSelected(String(result.optionId));
      setOptions((current) => current.map((option) => ({
        ...option,
        votes: result.counts.find((count) => count.optionId === Number(option.id))?.votes ?? 0,
      })));
      setVoters(result.voters);
    });
  }

  const previewVoters = voters.slice(0, 4);

  return (
    <section className={styles.poll} aria-label="Polling">
      <div className={styles.pollHeader}>
        <span className={styles.pollIcon}><Vote size={17} /></span>
        <div><strong>{poll.question}</strong><small>{totalVotes} suara · Pilih satu jawaban</small></div>
      </div>
      <div className={styles.pollOptions}>
        {options.map((option) => {
          const isSelected = selected === option.id;
          const percentage = totalVotes ? Math.round((option.votes / totalVotes) * 100) : 0;
          return (
            <button type="button" key={option.id} className={`${styles.pollOption} ${isSelected ? styles.pollOptionSelected : ""}`} onClick={() => vote(option.id)} disabled={pending} aria-pressed={isSelected}>
              <span className={styles.pollOptionTop}><span>{isSelected && <Check size={15} />} {option.text}</span><b>{percentage}%</b></span>
              <span className={styles.pollBar}><span style={{ width: `${percentage}%` }} /></span>
              <span className={styles.pollVotes}>{option.votes} suara</span>
            </button>
          );
        })}
      </div>

      {voters.length > 0 && (
        <div className={styles.pollVotersSection}>
          <button
            type="button"
            className={styles.pollVotersToggle}
            onClick={() => setShowVoters((value) => !value)}
            aria-expanded={showVoters}
          >
            <span className={styles.pollVoterAvatars} aria-hidden="true">
              {previewVoters.map((voter) =>
                voter.photo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={voter.id} src={voter.photo} alt="" className={styles.pollVoterAvatar} />
                ) : (
                  <span key={voter.id} className={styles.pollVoterAvatarFallback}>
                    {voter.name.charAt(0).toUpperCase()}
                  </span>
                ),
              )}
            </span>
            <span className={styles.pollVotersLabel}>
              <Users size={13} aria-hidden="true" />
              {voters.length} orang ikut polling
            </span>
            <span className={styles.pollVotersChevron}>
              {showVoters ? <ChevronUp size={15} aria-hidden="true" /> : <ChevronDown size={15} aria-hidden="true" />}
            </span>
          </button>

          {showVoters && (
            <ul className={styles.pollVotersList} aria-label="Daftar peserta polling">
              {voters.map((voter) => (
                <li key={voter.id}>
                  <Link href={`/profil/${voter.id}`} className={styles.pollVoterItem}>
                    {voter.photo ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={voter.photo} alt="" className={styles.pollVoterItemAvatar} />
                    ) : (
                      <span className={styles.pollVoterItemFallback}>
                        {voter.name.charAt(0).toUpperCase()}
                      </span>
                    )}
                    <span>{voter.name}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {pending && <span className={styles.pollLoading}><LoaderCircle size={15} /> Menyimpan pilihan...</span>}
    </section>
  );
}
