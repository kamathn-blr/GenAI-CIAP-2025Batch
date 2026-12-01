import { useState } from 'react';
import { Search, Send } from 'lucide-react';

const EMOJI_GROUPS = [
  {
    label: 'Smileys',
    items: ['😀', '😂', '🥹', '😊', '😍', '🤩', '😎', '🤔', '😅', '🙌', '🥳', '🤯', '😴', '😭', '🙏', '🤝'],
  },
  {
    label: 'Reactions',
    items: ['👍', '👎', '👏', '🔥', '💯', '❤️', '✨', '🎉', '🚀', '⚡', '✅', '❌', '👀', '💡', '🏆', '💪'],
  },
  {
    label: 'Work & Dev',
    items: ['💻', '🐛', '🛠️', '📌', '📝', '📊', '📅', '⏰', '☕', '🎯', '🔒', '📦', '🧠', '📣', '📞', '🎥'],
  },
];

const CURATED_GIFS = [
  {
    title: 'Party Celebrate',
    tags: 'party celebrate congrats confetti yay',
    url: 'https://fonts.gstatic.com/s/e/notoemoji/latest/1f389/512.gif',
  },
  {
    title: 'Thumbs Up',
    tags: 'thumbs up ok approve yes good job nice',
    url: 'https://fonts.gstatic.com/s/e/notoemoji/latest/1f44d/512.gif',
  },
  {
    title: 'Clapping',
    tags: 'clap applause bravo awesome congrats',
    url: 'https://fonts.gstatic.com/s/e/notoemoji/latest/1f44f/512.gif',
  },
  {
    title: 'Rocket Ship It',
    tags: 'rocket launch ship deploy fast win',
    url: 'https://fonts.gstatic.com/s/e/notoemoji/latest/1f680/512.gif',
  },
  {
    title: 'Fire Lit',
    tags: 'fire lit hot amazing cool great',
    url: 'https://fonts.gstatic.com/s/e/notoemoji/latest/1f525/512.gif',
  },
  {
    title: 'Laughing',
    tags: 'laugh lol haha funny joy tears',
    url: 'https://fonts.gstatic.com/s/e/notoemoji/latest/1f602/512.gif',
  },
  {
    title: 'Love Heart',
    tags: 'love heart thanks appreciate',
    url: 'https://fonts.gstatic.com/s/e/notoemoji/latest/2764_fe0f/512.gif',
  },
  {
    title: 'Thinking',
    tags: 'think hmm idea question review',
    url: 'https://fonts.gstatic.com/s/e/notoemoji/latest/1f914/512.gif',
  },
  {
    title: 'Coffee Break',
    tags: 'coffee break morning tired tea',
    url: 'https://fonts.gstatic.com/s/e/notoemoji/latest/2615/512.gif',
  },
  {
    title: 'Coding Laptop',
    tags: 'code coding work dev laptop build',
    url: 'https://fonts.gstatic.com/s/e/notoemoji/latest/1f4bb/512.gif',
  },
  {
    title: 'Cool Shades',
    tags: 'cool deal with it sunglasses awesome',
    url: 'https://fonts.gstatic.com/s/e/notoemoji/latest/1f60e/512.gif',
  },
  {
    title: 'Party Face',
    tags: 'party birthday celebrate fun woohoo',
    url: 'https://fonts.gstatic.com/s/e/notoemoji/latest/1f973/512.gif',
  },
  {
    title: 'Raise Hands',
    tags: 'hands celebrate hooray yay success',
    url: 'https://fonts.gstatic.com/s/e/notoemoji/latest/1f64c/512.gif',
  },
  {
    title: '100 Percent',
    tags: '100 perfect agree score yes',
    url: 'https://fonts.gstatic.com/s/e/notoemoji/latest/1f4af/512.gif',
  },
  {
    title: 'Mind Blown',
    tags: 'mind blown wow shocked crazy',
    url: 'https://fonts.gstatic.com/s/e/notoemoji/latest/1f92f/512.gif',
  },
  {
    title: 'Bug Alert',
    tags: 'bug debug error fix code',
    url: 'https://fonts.gstatic.com/s/e/notoemoji/latest/1f41b/512.gif',
  },
];

export function EmojiPickerPopover({ onSelect }) {
  return (
    <div className="w-72 rounded-2xl border border-[#E5E6F3] dark:border-[#2D3158] bg-white dark:bg-[#1D1F3A] p-3 shadow-2xl space-y-2.5 max-h-72 overflow-y-auto">
      {EMOJI_GROUPS.map((group) => (
        <div key={group.label}>
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
            {group.label}
          </p>
          <div className="grid grid-cols-8 gap-1">
            {group.items.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => onSelect(emoji)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-lg hover:bg-[#EFEFFC] dark:hover:bg-[#25284A] transition-colors"
              >
                {emoji}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export function GifPickerPopover({ onSelectGif }) {
  const [query, setQuery] = useState('');
  const [customUrl, setCustomUrl] = useState('');

  const filtered = CURATED_GIFS.filter((g) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return g.title.toLowerCase().includes(q) || g.tags.includes(q);
  });

  const handleCustomSubmit = (e) => {
    e.preventDefault();
    const trimmed = customUrl.trim();
    if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://')) return;
    onSelectGif(trimmed, 'GIF');
    setCustomUrl('');
  };

  return (
    <div className="w-80 rounded-2xl border border-[#E5E6F3] dark:border-[#2D3158] bg-white dark:bg-[#1D1F3A] p-3 shadow-2xl space-y-2.5">
      <div className="relative">
        <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search reaction GIFs..."
          className="input-field py-1.5 pl-8 text-xs"
        />
      </div>

      <div className="grid grid-cols-4 gap-2 max-h-52 overflow-y-auto pr-0.5">
        {filtered.length === 0 ? (
          <p className="col-span-4 py-6 text-center text-xs text-slate-400">
            No matching GIFs. Paste any GIF link below!
          </p>
        ) : (
          filtered.map((gif) => (
            <button
              key={gif.url}
              type="button"
              onClick={() => onSelectGif(gif.url, gif.title)}
              title={gif.title}
              className="group flex flex-col items-center rounded-xl border border-[#E5E6F3] dark:border-[#2D3158] bg-[#F7F7FC] dark:bg-[#15162B] p-1.5 hover:border-[#6257E8] transition-colors"
            >
              <img
                src={gif.url}
                alt={gif.title}
                loading="lazy"
                className="h-12 w-12 object-contain group-hover:scale-110 transition-transform"
              />
              <span className="mt-1 w-full truncate text-[9px] font-medium text-slate-500">
                {gif.title}
              </span>
            </button>
          ))
        )}
      </div>

      <form onSubmit={handleCustomSubmit} className="flex gap-1.5 pt-1.5 border-t border-[#E5E6F3] dark:border-[#2D3158]">
        <input
          type="url"
          value={customUrl}
          onChange={(e) => setCustomUrl(e.target.value)}
          placeholder="Or paste https://...gif URL"
          className="input-field py-1.5 text-[11px] flex-1"
        />
        <button type="submit" className="btn-primary py-1.5 px-2.5 text-xs" title="Send GIF URL">
          <Send className="h-3.5 w-3.5" />
        </button>
      </form>
    </div>
  );
}
