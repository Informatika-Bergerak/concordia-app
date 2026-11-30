"use client";

import { useState, useTransition } from "react";
import { Check, LoaderCircle, Vote } from "lucide-react";
import { voteForumPollAction } from "@/modules/forum/actions";
import type { FeedPost } from "@/modules/forum/types";
import styles from "./post-card.module.css";

type Poll = NonNullable<FeedPost["poll"]>;

export function PollCard({ poll }: { poll: Poll }) {
  const [options, setOptions] = useState(poll.options);
  const [selected, setSelected] = useState(poll.viewerOptionId);
  const [pending, startTransition] = useTransition();
  const totalVotes = options.reduce((total, option) => total + option.votes, 0);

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
    });
  }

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
      {pending && <span className={styles.pollLoading}><LoaderCircle size={15} /> Menyimpan pilihan...</span>}
    </section>
  );
}
