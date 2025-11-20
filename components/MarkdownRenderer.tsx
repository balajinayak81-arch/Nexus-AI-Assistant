import React from 'react';

interface MarkdownRendererProps {
  content: string;
}

// A lightweight manual renderer to avoid large dependencies in this specific constraint environment.
// Handles code blocks, bold, and basic paragraphs.
const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({ content }) => {
  
  const parseContent = (text: string) => {
    const parts = [];
    let lastIndex = 0;
    const codeBlockRegex = /```(\w+)?\n([\s\S]*?)```/g;
    
    let match;
    while ((match = codeBlockRegex.exec(text)) !== null) {
      // Add text before code block
      if (match.index > lastIndex) {
        parts.push(
          <TextPart key={lastIndex} text={text.substring(lastIndex, match.index)} />
        );
      }
      
      // Add code block
      parts.push(
        <div key={match.index} className="my-4 rounded-lg overflow-hidden bg-gray-900 border border-gray-700">
          <div className="px-4 py-1 bg-gray-800 text-xs text-gray-400 uppercase font-mono border-b border-gray-700">
            {match[1] || 'code'}
          </div>
          <pre className="p-4 overflow-x-auto text-sm text-emerald-400 font-mono">
            <code>{match[2]}</code>
          </pre>
        </div>
      );
      
      lastIndex = match.index + match[0].length;
    }
    
    // Add remaining text
    if (lastIndex < text.length) {
      parts.push(<TextPart key={lastIndex} text={text.substring(lastIndex)} />);
    }
    
    return parts;
  };

  const TextPart: React.FC<{ text: string }> = ({ text }) => {
    // Split by newlines for paragraphs
    const paragraphs = text.split('\n').filter(p => p.trim() !== '');
    return (
      <>
        {paragraphs.map((p, i) => {
          // Simple bold parser
          const parts = p.split(/(\*\*.*?\*\*)/g).map((part, j) => {
            if (part.startsWith('**') && part.endsWith('**')) {
              return <strong key={j} className="font-bold text-white">{part.slice(2, -2)}</strong>;
            }
            return part;
          });
          return <p key={i} className="mb-2 leading-relaxed text-gray-300">{parts}</p>;
        })}
      </>
    );
  };

  return <div className="markdown-body">{parseContent(content)}</div>;
};

export default MarkdownRenderer;