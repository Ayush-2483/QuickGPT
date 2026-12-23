import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import rehypeHighlight from 'rehype-highlight'

const markdownOptions = {
  remarkPlugins: [remarkGfm],
  rehypePlugins: [rehypeHighlight],
  components: {
    img: ({ alt }) => <span>{alt}</span>,
    a: ({ href, children }) => <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>,
  },
}

export default function RichText({ children }) {
  return <div className="markdown"><Markdown {...markdownOptions}>{children}</Markdown></div>
}
